import secrets
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Dict, List, Optional

from sqlalchemy import func, select, text, update
from sqlalchemy.orm import Session

from app.core.exceptions import (
    AppException,
    ConflictError,
    InsufficientInventoryError,
    NotFoundError,
)
from app.core.security import generate_qr_token
from app.models.auth import User
from app.models.event import Event
from app.models.operations import CheckIn, NotificationLog
from app.models.ticket import Booking, BookingItem, Payment, Ticket, TicketCategory
from app.schemas.booking import (
    BookingCreate,
    BookingUpdate,
    CancelBookingRequest,
    PaymentCreate,
    RefundBookingRequest,
)
from app.services.audit_service import record_audit_log


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _generate_booking_reference(db: Session) -> str:
    year = _utcnow().year
    seq_val = db.execute(text("SELECT nextval('booking_ref_seq')")).scalar_one()
    return f"EVT-{year}-{int(seq_val):04d}"


def _generate_ticket_codes(db: Session, count: int) -> List[str]:
    """Generate `count` unique ticket codes using a single batch collision check."""
    year = _utcnow().year
    codes: List[str] = []
    seen: set[str] = set()
    while len(codes) < count:
        batch = []
        while len(batch) < (count - len(codes)):
            candidate = f"TKT-{year}-{secrets.token_hex(4).upper()}"
            if candidate not in seen:
                seen.add(candidate)
                batch.append(candidate)
        existing = set(
            db.scalars(select(Ticket.ticket_code).where(Ticket.ticket_code.in_(batch))).all()
        )
        for candidate in batch:
            if candidate not in existing:
                codes.append(candidate)
    return codes


def _issue_tickets_for_booking(
    db: Session,
    booking: Booking,
    event: Event,
    actor: User,
    attendee_names: Optional[List[str]] = None,
    locked_cats: Optional[Dict[uuid.UUID, TicketCategory]] = None,
) -> List[Ticket]:
    """
    Lock ticket categories in deterministic order, verify inventory,
    increment issued_quantity, and generate ONE unique QR ticket per seat.
    """
    now = _utcnow()

    if event.status in ("issuance_closed", "archived"):
        raise ConflictError(f"Ticket issuance is closed for event '{event.name}' (status: {event.status})")

    cat_ids = sorted({item.category_id for item in booking.items})
    if locked_cats is None:
        cats_list = db.scalars(
            select(TicketCategory)
            .where(TicketCategory.id.in_(cat_ids), TicketCategory.deleted_at.is_(None))
            .order_by(TicketCategory.id)
            .with_for_update()
        ).all()
        locked_cats = {c.id: c for c in cats_list}

    for cid in cat_ids:
        cat = locked_cats.get(cid)
        if not cat or cat.event_id != event.id:
            raise NotFoundError(f"Ticket category {cid} not found for this event")
        if cat.status != "active":
            raise ConflictError(f"Ticket category '{cat.name}' is currently '{cat.status}'")
        if cat.sales_start_at and now < cat.sales_start_at:
            raise ConflictError(f"Sales window for '{cat.name}' has not started yet")
        if cat.sales_end_at and now > cat.sales_end_at:
            raise ConflictError(f"Sales window for '{cat.name}' has ended")

    # Aggregate requested quantities per category
    qty_by_cat: Dict[uuid.UUID, int] = {}
    for item in booking.items:
        qty_by_cat[item.category_id] = qty_by_cat.get(item.category_id, 0) + item.quantity

    # Check category limits & overall event capacity
    total_issued_event = db.scalar(
        select(func.coalesce(func.sum(TicketCategory.issued_quantity), 0)).where(
            TicketCategory.event_id == event.id,
            TicketCategory.deleted_at.is_(None),
        )
    ) or 0
    total_requested = sum(qty_by_cat.values())
    if total_issued_event + total_requested > event.total_capacity:
        raise InsufficientInventoryError(
            f"Requested {total_requested} tickets exceeds remaining event capacity "
            f"({max(0, event.total_capacity - total_issued_event)} left)"
        )

    for cid, req_qty in qty_by_cat.items():
        cat = locked_cats[cid]
        remaining = cat.total_allocated - cat.issued_quantity
        if req_qty > remaining:
            raise InsufficientInventoryError(
                f"Insufficient inventory for '{cat.name}': requested {req_qty}, remaining {remaining}"
            )

    # Generate all unique ticket codes in one DB round-trip
    ticket_codes = _generate_ticket_codes(db, total_requested)
    code_idx = 0

    # Update inventory and create individual tickets
    created_tickets: List[Ticket] = []
    name_idx = 0
    for item in booking.items:
        cat = locked_cats[item.category_id]
        cat.issued_quantity += item.quantity
        if cat.issued_quantity >= cat.total_allocated:
            cat.status = "sold_out"

        for _ in range(item.quantity):
            attendee_name = booking.customer_name
            if attendee_names and name_idx < len(attendee_names) and attendee_names[name_idx].strip():
                attendee_name = attendee_names[name_idx].strip()
            name_idx += 1

            _, token_hash, encrypted_token = generate_qr_token()
            ticket = Ticket(
                ticket_code=ticket_codes[code_idx],
                booking_id=booking.id,
                booking_item_id=item.id,
                event_id=event.id,
                category_id=cat.id,
                attendee_name=attendee_name,
                attendee_phone=booking.customer_phone,
                token_hash=token_hash,
                qr_token_encrypted=encrypted_token,
                status="active",
                issued_at=now,
            )
            ticket.category = cat
            code_idx += 1
            db.add(ticket)
            created_tickets.append(ticket)

    booking.status = "confirmed"
    booking.confirmed_by_id = actor.id
    booking.confirmed_at = now
    booking.tickets = created_tickets
    db.flush()
    return created_tickets


def create_manual_booking(
    db: Session,
    payload: BookingCreate,
    actor: User,
    *,
    can_confirm: bool = True,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> Booking:
    event = db.scalar(
        select(Event).where(Event.id == payload.event_id, Event.deleted_at.is_(None))
    )
    if not event:
        raise NotFoundError("Event not found")
    if event.status in ("archived", "issuance_closed"):
        raise ConflictError(f"Cannot create booking: event is '{event.status}'")

    # Lock categories in sorted order BEFORE inserting booking_items to avoid FOR KEY SHARE -> FOR UPDATE deadlocks
    cat_ids = sorted({item.category_id for item in payload.items})
    cats_list = db.scalars(
        select(TicketCategory)
        .where(
            TicketCategory.id.in_(cat_ids),
            TicketCategory.event_id == event.id,
            TicketCategory.deleted_at.is_(None),
        )
        .order_by(TicketCategory.id)
        .with_for_update()
    ).all()
    cat_cache: Dict[uuid.UUID, TicketCategory] = {c.id: c for c in cats_list}
    for cid in cat_ids:
        if cid not in cat_cache:
            raise NotFoundError(f"Ticket category {cid} not found for event")

    subtotal = Decimal("0.00")

    for item_in in payload.items:
        cat = cat_cache[item_in.category_id]
        subtotal += cat.price * item_in.quantity

    is_comp = payload.is_complimentary or payload.payment_status == "complimentary"
    if is_comp:
        discount = subtotal
        final_amount = Decimal("0.00")
        paid_amount = Decimal("0.00")
        payment_status = "complimentary"
    else:
        discount = min(payload.discount_amount, subtotal)
        final_amount = max(Decimal("0.00"), subtotal - discount)
        payment_status = payload.payment_status
        if payment_status == "paid":
            paid_amount = final_amount if payload.paid_amount is None else payload.paid_amount
            if paid_amount < final_amount:
                raise AppException("Paid amount cannot be less than final amount when status is 'paid'")
        elif payment_status == "partially_paid":
            paid_amount = payload.paid_amount or Decimal("0.00")
            if paid_amount <= 0 or paid_amount >= final_amount:
                raise AppException(
                    "Partially paid bookings must have 0 < paid_amount < final_amount"
                )
        elif payment_status == "pending":
            paid_amount = payload.paid_amount or Decimal("0.00")
            if paid_amount >= final_amount and final_amount > 0:
                payment_status = "paid"
        else:
            paid_amount = Decimal("0.00")

    booking = Booking(
        booking_reference=_generate_booking_reference(db),
        event_id=event.id,
        customer_name=payload.customer_name.strip(),
        customer_phone=payload.customer_phone.strip(),
        customer_email=str(payload.customer_email) if payload.customer_email else None,
        customer_city=payload.customer_city.strip() if payload.customer_city else None,
        status="pending",
        payment_status=payment_status,
        payment_method=payload.payment_method,
        subtotal_amount=subtotal,
        discount_amount=discount,
        final_amount=final_amount,
        paid_amount=paid_amount,
        is_complimentary=is_comp,
        notes=payload.notes,
        created_by_id=actor.id,
    )
    db.add(booking)
    db.flush()

    created_items: List[BookingItem] = []
    for item_in in payload.items:
        cat = cat_cache[item_in.category_id]
        unit_price = Decimal("0.00") if is_comp else cat.price
        b_item = BookingItem(
            booking_id=booking.id,
            category_id=cat.id,
            quantity=item_in.quantity,
            unit_price=unit_price,
            total_price=unit_price * item_in.quantity,
        )
        b_item.category = cat
        db.add(b_item)
        created_items.append(b_item)
    db.flush()
    booking.event = event
    booking.items = created_items
    booking.tickets = []

    if paid_amount > 0:
        payment = Payment(
            booking_id=booking.id,
            amount=paid_amount,
            payment_method=payload.payment_method,
            payment_type="payment",
            reference_number=payload.payment_reference,
            notes="Initial payment recorded at booking creation",
            recorded_by_id=actor.id,
            paid_at=_utcnow(),
        )
        db.add(payment)
        booking.payments = [payment]
    else:
        booking.payments = []

    if payload.confirm_immediately and can_confirm:
        _issue_tickets_for_booking(
            db,
            booking,
            event,
            actor,
            attendee_names=payload.attendee_names,
            locked_cats=cat_cache,
        )

    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="booking.create",
        entity_type="booking",
        entity_id=str(booking.id),
        new_values={
            "booking_reference": booking.booking_reference,
            "customer_name": booking.customer_name,
            "status": booking.status,
            "payment_status": booking.payment_status,
            "final_amount": str(booking.final_amount),
            "paid_amount": str(booking.paid_amount),
            "is_complimentary": booking.is_complimentary,
            "tickets_count": sum(i.quantity for i in booking.items) if booking.status == "confirmed" else 0,
        },
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.flush()
    return booking


def confirm_booking(
    db: Session,
    booking_id: uuid.UUID,
    actor: User,
    *,
    attendee_names: Optional[List[str]] = None,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> Booking:
    booking = db.scalar(
        select(Booking).where(Booking.id == booking_id, Booking.deleted_at.is_(None)).with_for_update()
    )
    if not booking:
        raise NotFoundError("Booking not found")
    if booking.status == "confirmed":
        raise ConflictError("Booking is already confirmed")
    if booking.status in ("cancelled", "refunded"):
        raise ConflictError(f"Cannot confirm a {booking.status} booking")

    event = db.get(Event, booking.event_id)
    if not event:
        raise NotFoundError("Event not found")

    tickets = _issue_tickets_for_booking(db, booking, event, actor, attendee_names=attendee_names)
    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="booking.confirm",
        entity_type="booking",
        entity_id=str(booking.id),
        old_values={"status": "pending"},
        new_values={"status": "confirmed", "tickets_issued": len(tickets)},
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.flush()
    return booking


def update_booking_details(
    db: Session,
    booking_id: uuid.UUID,
    payload: BookingUpdate,
    actor: User,
    *,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> Booking:
    booking = db.scalar(select(Booking).where(Booking.id == booking_id, Booking.deleted_at.is_(None)))
    if not booking:
        raise NotFoundError("Booking not found")

    old_vals = {
        "customer_name": booking.customer_name,
        "customer_phone": booking.customer_phone,
        "customer_email": booking.customer_email,
        "customer_city": booking.customer_city,
        "notes": booking.notes,
    }
    if payload.customer_name is not None:
        booking.customer_name = payload.customer_name.strip()
    if payload.customer_phone is not None:
        booking.customer_phone = payload.customer_phone.strip()
    if payload.customer_email is not None:
        booking.customer_email = str(payload.customer_email)
    if payload.customer_city is not None:
        booking.customer_city = payload.customer_city.strip()
    if payload.notes is not None:
        booking.notes = payload.notes

    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="booking.update",
        entity_type="booking",
        entity_id=str(booking.id),
        old_values=old_vals,
        new_values={
            "customer_name": booking.customer_name,
            "customer_phone": booking.customer_phone,
            "customer_email": booking.customer_email,
            "customer_city": booking.customer_city,
            "notes": booking.notes,
        },
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.flush()
    return booking


def record_booking_payment(
    db: Session,
    booking_id: uuid.UUID,
    payload: PaymentCreate,
    actor: User,
    *,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> Booking:
    booking = db.scalar(
        select(Booking).where(Booking.id == booking_id, Booking.deleted_at.is_(None)).with_for_update()
    )
    if not booking:
        raise NotFoundError("Booking not found")
    if booking.status in ("cancelled", "refunded"):
        raise ConflictError(f"Cannot record payment on a {booking.status} booking")
    if booking.is_complimentary:
        raise ConflictError("Cannot record payment on a complimentary booking")

    old_status = booking.payment_status
    old_paid = booking.paid_amount

    payment = Payment(
        booking_id=booking.id,
        amount=payload.amount,
        payment_method=payload.payment_method,
        payment_type="payment",
        reference_number=payload.reference_number,
        notes=payload.notes,
        recorded_by_id=actor.id,
        paid_at=_utcnow(),
    )
    db.add(payment)

    booking.paid_amount = booking.paid_amount + payload.amount
    booking.payment_method = payload.payment_method
    if booking.paid_amount >= booking.final_amount:
        booking.payment_status = "paid"
    elif booking.paid_amount > Decimal("0.00"):
        booking.payment_status = "partially_paid"

    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="booking.payment_recorded",
        entity_type="booking",
        entity_id=str(booking.id),
        old_values={"payment_status": old_status, "paid_amount": str(old_paid)},
        new_values={
            "payment_status": booking.payment_status,
            "paid_amount": str(booking.paid_amount),
            "payment_added": str(payload.amount),
            "payment_method": payload.payment_method,
        },
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.flush()
    return booking


def _release_category_counts(db: Session, cat_counts: Dict[uuid.UUID, int]) -> None:
    for cid in sorted(cat_counts.keys()):
        cat = db.scalar(select(TicketCategory).where(TicketCategory.id == cid).with_for_update())
        if cat:
            cat.issued_quantity = max(0, cat.issued_quantity - cat_counts[cid])
            if cat.status == "sold_out" and cat.issued_quantity < cat.total_allocated:
                cat.status = "active"


def _release_unused_tickets_and_mark(
    db: Session,
    booking: Booking,
    new_ticket_status: str,
) -> int:
    tickets = db.scalars(select(Ticket).where(Ticket.booking_id == booking.id).with_for_update()).all()
    if any(t.status == "used" for t in tickets):
        raise ConflictError("Cannot invalidate booking: one or more tickets have already been checked in")

    cat_counts: Dict[uuid.UUID, int] = {}
    invalidated_count = 0
    for t in tickets:
        if t.status == "active":
            t.status = new_ticket_status
            cat_counts[t.category_id] = cat_counts.get(t.category_id, 0) + 1
            invalidated_count += 1

    _release_category_counts(db, cat_counts)
    return invalidated_count


def cancel_booking(
    db: Session,
    booking_id: uuid.UUID,
    payload: CancelBookingRequest,
    actor: User,
    *,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> Booking:
    booking = db.scalar(
        select(Booking).where(Booking.id == booking_id, Booking.deleted_at.is_(None)).with_for_update()
    )
    if not booking:
        raise NotFoundError("Booking not found")
    if booking.status == "cancelled":
        raise ConflictError("Booking is already cancelled")
    if booking.status == "refunded":
        raise ConflictError("Booking has already been refunded")

    old_status = booking.status
    invalidated = _release_unused_tickets_and_mark(db, booking, "cancelled")

    booking.status = "cancelled"
    booking.cancelled_at = _utcnow()
    booking.cancellation_reason = payload.reason

    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="booking.cancel",
        entity_type="booking",
        entity_id=str(booking.id),
        old_values={"status": old_status},
        new_values={
            "status": "cancelled",
            "reason": payload.reason,
            "tickets_invalidated": invalidated,
        },
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.flush()
    return booking


def refund_booking(
    db: Session,
    booking_id: uuid.UUID,
    payload: RefundBookingRequest,
    actor: User,
    *,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> Booking:
    booking = db.scalar(
        select(Booking).where(Booking.id == booking_id, Booking.deleted_at.is_(None)).with_for_update()
    )
    if not booking:
        raise NotFoundError("Booking not found")
    if booking.status == "refunded":
        raise ConflictError("Booking is already refunded")

    refund_amt = booking.paid_amount if payload.refund_amount is None else payload.refund_amount
    if refund_amt > booking.paid_amount:
        raise AppException("Refund amount cannot exceed paid amount")

    invalidated = 0
    if payload.invalidate_tickets:
        invalidated = _release_unused_tickets_and_mark(db, booking, "refunded")

    if refund_amt > 0:
        refund_payment = Payment(
            booking_id=booking.id,
            amount=refund_amt,
            payment_method=payload.payment_method,
            payment_type="refund",
            reference_number=payload.reference_number,
            notes=payload.reason or "Booking refund",
            recorded_by_id=actor.id,
            paid_at=_utcnow(),
        )
        db.add(refund_payment)

    old_status = booking.status
    old_pay_status = booking.payment_status
    booking.status = "refunded"
    booking.payment_status = "refunded"
    booking.cancelled_at = _utcnow()
    booking.cancellation_reason = payload.reason

    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="booking.refund",
        entity_type="booking",
        entity_id=str(booking.id),
        old_values={"status": old_status, "payment_status": old_pay_status},
        new_values={
            "status": "refunded",
            "payment_status": "refunded",
            "refund_amount": str(refund_amt),
            "tickets_invalidated": invalidated,
        },
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.flush()
    return booking


def reissue_ticket(
    db: Session,
    ticket_id: uuid.UUID,
    actor: User,
    *,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> Ticket:
    ticket = db.scalar(select(Ticket).where(Ticket.id == ticket_id).with_for_update())
    if not ticket:
        raise NotFoundError("Ticket not found")
    if ticket.status != "active":
        raise ConflictError(f"Only active tickets can be reissued (current status: {ticket.status})")

    _, new_hash, new_encrypted = generate_qr_token()
    ticket.token_hash = new_hash
    ticket.qr_token_encrypted = new_encrypted
    ticket.reissue_count += 1
    ticket.issued_at = _utcnow()

    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="ticket.reissue",
        entity_type="ticket",
        entity_id=str(ticket.id),
        new_values={"ticket_code": ticket.ticket_code, "reissue_count": ticket.reissue_count},
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.flush()
    return ticket


def delete_ticket(
    db: Session,
    ticket_id: uuid.UUID,
    actor: User,
    *,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> Dict[str, object]:
    ticket = db.scalar(select(Ticket).where(Ticket.id == ticket_id).with_for_update())
    if not ticket:
        raise NotFoundError("Ticket not found")

    booking = db.scalar(
        select(Booking).where(Booking.id == ticket.booking_id, Booking.deleted_at.is_(None)).with_for_update()
    )
    if not booking:
        raise NotFoundError("Related booking not found")

    ticket_code = ticket.ticket_code
    prev_status = ticket.status
    cat_id = ticket.category_id
    booking_item_id = ticket.booking_item_id

    if prev_status in ("active", "used"):
        _release_category_counts(db, {cat_id: 1})

    db.execute(update(CheckIn).where(CheckIn.ticket_id == ticket.id).values(ticket_id=None))
    db.execute(update(NotificationLog).where(NotificationLog.ticket_id == ticket.id).values(ticket_id=None))
    db.delete(ticket)
    db.flush()

    item = db.scalar(select(BookingItem).where(BookingItem.id == booking_item_id).with_for_update())
    if item:
        if item.quantity > 1:
            item.quantity -= 1
            item.total_price = item.unit_price * item.quantity
        else:
            db.delete(item)
        db.flush()

    remaining_tickets = db.scalars(select(Ticket).where(Ticket.booking_id == booking.id)).all()
    remaining_items = db.scalars(select(BookingItem).where(BookingItem.booking_id == booking.id)).all()

    booking_deleted = False
    if len(remaining_tickets) == 0 and len(remaining_items) == 0:
        booking.status = "cancelled"
        booking.deleted_at = _utcnow()
        booking_deleted = True
    else:
        new_subtotal = sum((it.total_price for it in remaining_items), Decimal("0.00"))
        booking.subtotal_amount = new_subtotal
        booking.discount_amount = min(booking.discount_amount, new_subtotal)
        booking.final_amount = max(Decimal("0.00"), new_subtotal - booking.discount_amount)

    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="ticket.delete",
        entity_type="ticket",
        entity_id=str(ticket_id),
        old_values={
            "ticket_code": ticket_code,
            "previous_status": prev_status,
            "booking_reference": booking.booking_reference,
        },
        new_values={"booking_deleted": booking_deleted},
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.flush()
    return {
        "deleted": True,
        "ticket_code": ticket_code,
        "booking_id": str(booking.id),
        "booking_deleted": booking_deleted,
    }


def delete_booking(
    db: Session,
    booking_id: uuid.UUID,
    actor: User,
    *,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> Dict[str, object]:
    booking = db.scalar(
        select(Booking).where(Booking.id == booking_id, Booking.deleted_at.is_(None)).with_for_update()
    )
    if not booking:
        raise NotFoundError("Booking not found")

    tickets = db.scalars(select(Ticket).where(Ticket.booking_id == booking.id).with_for_update()).all()
    cat_counts: Dict[uuid.UUID, int] = {}
    ticket_ids = [t.id for t in tickets]
    for t in tickets:
        if t.status in ("active", "used"):
            cat_counts[t.category_id] = cat_counts.get(t.category_id, 0) + 1

    _release_category_counts(db, cat_counts)

    if ticket_ids:
        db.execute(update(CheckIn).where(CheckIn.ticket_id.in_(ticket_ids)).values(ticket_id=None))
        db.execute(update(NotificationLog).where(NotificationLog.ticket_id.in_(ticket_ids)).values(ticket_id=None))
        for t in tickets:
            db.delete(t)

    booking_ref = booking.booking_reference
    booking.status = "cancelled"
    booking.deleted_at = _utcnow()

    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="booking.delete",
        entity_type="booking",
        entity_id=str(booking.id),
        old_values={"booking_reference": booking_ref, "tickets_count": len(tickets)},
        new_values={"deleted": True},
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.flush()
    return {
        "deleted": True,
        "booking_reference": booking_ref,
        "tickets_deleted": len(tickets),
    }
