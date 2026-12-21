from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import ConflictError, NotFoundError
from app.core.security import decrypt_qr_token
from app.middleware.auth import extract_client_meta, get_user_permissions, require_permission
from app.models.auth import User
from app.models.event import Event
from app.models.ticket import Booking, BookingItem, Ticket
from app.schemas.booking import (
    BookingCreate,
    BookingDetailOut,
    BookingItemOut,
    BookingOut,
    BookingUpdate,
    CancelBookingRequest,
    PaymentCreate,
    RefundBookingRequest,
    TicketOut,
)
from app.services.booking_service import (
    cancel_booking,
    confirm_booking,
    create_manual_booking,
    delete_booking,
    delete_ticket,
    record_booking_payment,
    refund_booking,
    reissue_ticket,
    update_booking_details,
)
from app.services.notification_service import send_email_notification
from app.services.pdf_service import (
    build_booking_combined_pdf,
    build_booking_tickets_zip,
    build_single_ticket_pdf,
    generate_qr_png_bytes,
)

router = APIRouter(tags=["Manual Bookings & Tickets"])


def _to_booking_item_out(item: BookingItem) -> BookingItemOut:
    return BookingItemOut(
        id=item.id,
        category_id=item.category_id,
        category_name=item.category.name if item.category else None,
        quantity=item.quantity,
        unit_price=item.unit_price,
        total_price=item.total_price,
    )


def _to_ticket_out(t: Ticket) -> TicketOut:
    return TicketOut(
        id=t.id,
        ticket_code=t.ticket_code,
        booking_id=t.booking_id,
        event_id=t.event_id,
        category_id=t.category_id,
        category_name=t.category.name if t.category else None,
        attendee_name=t.attendee_name,
        attendee_phone=t.attendee_phone,
        status=t.status,
        issued_at=t.issued_at,
        checked_in_at=t.checked_in_at,
        reissue_count=t.reissue_count,
        created_at=t.created_at,
    )


def _to_booking_out(b: Booking) -> BookingOut:
    return BookingOut(
        id=b.id,
        booking_reference=b.booking_reference,
        event_id=b.event_id,
        event_name=b.event.name if b.event else None,
        customer_name=b.customer_name,
        customer_phone=b.customer_phone,
        customer_email=b.customer_email,
        customer_city=b.customer_city,
        status=b.status,
        payment_status=b.payment_status,
        payment_method=b.payment_method,
        subtotal_amount=b.subtotal_amount,
        discount_amount=b.discount_amount,
        final_amount=b.final_amount,
        paid_amount=b.paid_amount,
        is_complimentary=b.is_complimentary,
        notes=b.notes,
        confirmed_at=b.confirmed_at,
        cancelled_at=b.cancelled_at,
        cancellation_reason=b.cancellation_reason,
        created_at=b.created_at,
        updated_at=b.updated_at,
        items=[_to_booking_item_out(i) for i in b.items],
    )


def _to_booking_detail(b: Booking) -> BookingDetailOut:
    base = _to_booking_out(b).model_dump()
    return BookingDetailOut(
        **base,
        tickets=[_to_ticket_out(t) for t in b.tickets],
        payments=b.payments,
    )


def _load_booking(db: Session, booking_id: UUID) -> Booking | None:
    return db.scalar(
        select(Booking)
        .options(
            selectinload(Booking.event),
            selectinload(Booking.items).selectinload(BookingItem.category),
            selectinload(Booking.tickets).selectinload(Ticket.category),
            selectinload(Booking.payments),
        )
        .where(Booking.id == booking_id, Booking.deleted_at.is_(None))
    )


@router.get("/bookings", response_model=List[BookingOut])
def list_bookings(
    event_id: Optional[UUID] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    payment_status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    _: User = Depends(require_permission("bookings:read")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Booking)
        .options(
            selectinload(Booking.event),
            selectinload(Booking.items).selectinload(BookingItem.category),
        )
        .where(Booking.deleted_at.is_(None))
    )
    if event_id:
        stmt = stmt.where(Booking.event_id == event_id)
    if status_filter:
        stmt = stmt.where(Booking.status == status_filter)
    if payment_status:
        stmt = stmt.where(Booking.payment_status == payment_status)
    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            (Booking.booking_reference.ilike(pattern))
            | (Booking.customer_name.ilike(pattern))
            | (Booking.customer_phone.ilike(pattern))
            | (Booking.customer_email.ilike(pattern))
        )

    bookings = db.scalars(
        stmt.order_by(Booking.created_at.desc()).offset(offset).limit(limit)
    ).all()
    return [_to_booking_out(b) for b in bookings]


@router.post("/bookings", response_model=BookingDetailOut, status_code=status.HTTP_201_CREATED)
def create_booking_endpoint(
    request: Request,
    payload: BookingCreate,
    actor: User = Depends(require_permission("bookings:write")),
    db: Session = Depends(get_db),
):
    ip, ua = extract_client_meta(request)
    perms = set(get_user_permissions(actor))
    can_confirm = (actor.role and actor.role.name == "super_admin") or ("bookings:confirm" in perms)

    booking = create_manual_booking(
        db,
        payload,
        actor,
        can_confirm=can_confirm,
        ip_address=ip,
        user_agent=ua,
    )
    db.commit()
    return _to_booking_detail(booking)


@router.get("/bookings/{booking_id}", response_model=BookingDetailOut)
def get_booking_detail(
    booking_id: UUID,
    _: User = Depends(require_permission("bookings:read")),
    db: Session = Depends(get_db),
):
    booking = _load_booking(db, booking_id)
    if not booking:
        raise NotFoundError("Booking not found")
    return _to_booking_detail(booking)


@router.patch("/bookings/{booking_id}", response_model=BookingDetailOut)
def patch_booking(
    request: Request,
    booking_id: UUID,
    payload: BookingUpdate,
    actor: User = Depends(require_permission("bookings:write")),
    db: Session = Depends(get_db),
):
    ip, ua = extract_client_meta(request)
    update_booking_details(db, booking_id, payload, actor, ip_address=ip, user_agent=ua)
    db.commit()
    loaded = _load_booking(db, booking_id)
    return _to_booking_detail(loaded)  # type: ignore[arg-type]


@router.post("/bookings/{booking_id}/confirm", response_model=BookingDetailOut)
def confirm_booking_endpoint(
    request: Request,
    booking_id: UUID,
    actor: User = Depends(require_permission("bookings:confirm")),
    db: Session = Depends(get_db),
):
    ip, ua = extract_client_meta(request)
    confirm_booking(db, booking_id, actor, ip_address=ip, user_agent=ua)
    db.commit()
    loaded = _load_booking(db, booking_id)
    return _to_booking_detail(loaded)  # type: ignore[arg-type]


@router.post("/bookings/{booking_id}/payments", response_model=BookingDetailOut)
def add_payment_endpoint(
    request: Request,
    booking_id: UUID,
    payload: PaymentCreate,
    actor: User = Depends(require_permission("payments:write")),
    db: Session = Depends(get_db),
):
    ip, ua = extract_client_meta(request)
    record_booking_payment(db, booking_id, payload, actor, ip_address=ip, user_agent=ua)
    db.commit()
    loaded = _load_booking(db, booking_id)
    return _to_booking_detail(loaded)  # type: ignore[arg-type]


@router.post("/bookings/{booking_id}/cancel", response_model=BookingDetailOut)
def cancel_booking_endpoint(
    request: Request,
    booking_id: UUID,
    payload: CancelBookingRequest,
    actor: User = Depends(require_permission("bookings:cancel")),
    db: Session = Depends(get_db),
):
    ip, ua = extract_client_meta(request)
    cancel_booking(db, booking_id, payload, actor, ip_address=ip, user_agent=ua)
    db.commit()
    loaded = _load_booking(db, booking_id)
    if loaded and loaded.customer_email:
        settings = get_settings()
        has_transport = (settings.EMAIL_PROVIDER == "resend" and bool(settings.RESEND_API_KEY)) or bool(settings.SMTP_HOST)
        if has_transport:
            try:
                send_email_notification(
                    db,
                    booking_id=loaded.id,
                    actor=actor,
                    email_type="cancellation",
                    include_combined_pdf=False,
                    idempotency_key=f"cancellation/{loaded.id}",
                )
                db.commit()
            except Exception:
                db.rollback()
    return _to_booking_detail(loaded)  # type: ignore[arg-type]


@router.post("/bookings/{booking_id}/refund", response_model=BookingDetailOut)
def refund_booking_endpoint(
    request: Request,
    booking_id: UUID,
    payload: RefundBookingRequest,
    actor: User = Depends(require_permission("bookings:refund")),
    db: Session = Depends(get_db),
):
    ip, ua = extract_client_meta(request)
    refund_booking(db, booking_id, payload, actor, ip_address=ip, user_agent=ua)
    db.commit()
    loaded = _load_booking(db, booking_id)
    if loaded and loaded.customer_email and payload.invalidate_tickets:
        settings = get_settings()
        has_transport = (settings.EMAIL_PROVIDER == "resend" and bool(settings.RESEND_API_KEY)) or bool(settings.SMTP_HOST)
        if has_transport:
            try:
                send_email_notification(
                    db,
                    booking_id=loaded.id,
                    actor=actor,
                    email_type="cancellation",
                    include_combined_pdf=False,
                    custom_note=f"Refund processed via {payload.payment_method}." + (f" Reason: {payload.reason}" if payload.reason else ""),
                    idempotency_key=f"refund-cancellation/{loaded.id}",
                )
                db.commit()
            except Exception:
                db.rollback()
    return _to_booking_detail(loaded)  # type: ignore[arg-type]


@router.get("/bookings/{booking_id}/pdf")
def download_booking_combined_pdf(
    booking_id: UUID,
    _: User = Depends(require_permission("tickets:download")),
    db: Session = Depends(get_db),
):
    booking = _load_booking(db, booking_id)
    if not booking:
        raise NotFoundError("Booking not found")
    if not booking.tickets:
        raise ConflictError("No tickets have been issued for this booking yet")
    event = db.get(Event, booking.event_id)
    if not event:
        raise NotFoundError("Event not found")

    pdf_bytes = build_booking_combined_pdf(booking, event)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{booking.booking_reference}_tickets.pdf"'
        },
    )


@router.get("/bookings/{booking_id}/zip")
def download_booking_zip(
    booking_id: UUID,
    _: User = Depends(require_permission("tickets:download")),
    db: Session = Depends(get_db),
):
    booking = _load_booking(db, booking_id)
    if not booking:
        raise NotFoundError("Booking not found")
    if not booking.tickets:
        raise ConflictError("No tickets have been issued for this booking yet")
    event = db.get(Event, booking.event_id)
    if not event:
        raise NotFoundError("Event not found")

    zip_bytes = build_booking_tickets_zip(booking, event)
    return Response(
        content=zip_bytes,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="{booking.booking_reference}_passes.zip"'
        },
    )


@router.get("/tickets", response_model=List[TicketOut])
def list_tickets(
    event_id: Optional[UUID] = Query(None),
    booking_id: Optional[UUID] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    _: User = Depends(require_permission("tickets:read")),
    db: Session = Depends(get_db),
):
    stmt = select(Ticket).options(selectinload(Ticket.category))
    if event_id:
        stmt = stmt.where(Ticket.event_id == event_id)
    if booking_id:
        stmt = stmt.where(Ticket.booking_id == booking_id)
    if status_filter:
        stmt = stmt.where(Ticket.status == status_filter)
    if search:
        pat = f"%{search.strip()}%"
        stmt = stmt.where(
            (Ticket.ticket_code.ilike(pat))
            | (Ticket.attendee_name.ilike(pat))
            | (Ticket.attendee_phone.ilike(pat))
        )
    tickets = db.scalars(stmt.order_by(Ticket.created_at.desc()).limit(limit)).all()
    return [_to_ticket_out(t) for t in tickets]


@router.get("/tickets/{ticket_id}/pdf")
def download_single_ticket_pdf(
    ticket_id: UUID,
    _: User = Depends(require_permission("tickets:download")),
    db: Session = Depends(get_db),
):
    ticket = db.scalar(
        select(Ticket).options(selectinload(Ticket.category)).where(Ticket.id == ticket_id)
    )
    if not ticket:
        raise NotFoundError("Ticket not found")
    booking = db.get(Booking, ticket.booking_id)
    event = db.get(Event, ticket.event_id)
    if not booking or not event:
        raise NotFoundError("Related booking or event not found")

    pdf_bytes = build_single_ticket_pdf(ticket, event, ticket.category, booking)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{ticket.ticket_code}.pdf"'},
    )


@router.get("/tickets/{ticket_id}/qr")
def preview_ticket_qr_png(
    ticket_id: UUID,
    _: User = Depends(require_permission("tickets:read")),
    db: Session = Depends(get_db),
):
    ticket = db.get(Ticket, ticket_id)
    if not ticket:
        raise NotFoundError("Ticket not found")
    raw_token = decrypt_qr_token(ticket.qr_token_encrypted)
    png_bytes = generate_qr_png_bytes(raw_token, box_size=10)
    return Response(content=png_bytes, media_type="image/png")


@router.post("/tickets/{ticket_id}/reissue", response_model=TicketOut)
def reissue_ticket_endpoint(
    request: Request,
    ticket_id: UUID,
    actor: User = Depends(require_permission("tickets:reissue")),
    db: Session = Depends(get_db),
):
    ip, ua = extract_client_meta(request)
    ticket = reissue_ticket(db, ticket_id, actor, ip_address=ip, user_agent=ua)
    db.commit()
    db.refresh(ticket)
    return _to_ticket_out(ticket)


@router.delete("/tickets/{ticket_id}")
def delete_ticket_endpoint(
    request: Request,
    ticket_id: UUID,
    actor: User = Depends(require_permission("bookings:cancel")),
    db: Session = Depends(get_db),
):
    ip, ua = extract_client_meta(request)
    result = delete_ticket(db, ticket_id, actor, ip_address=ip, user_agent=ua)
    db.commit()
    return result


@router.delete("/bookings/{booking_id}")
def delete_booking_endpoint(
    request: Request,
    booking_id: UUID,
    actor: User = Depends(require_permission("bookings:cancel")),
    db: Session = Depends(get_db),
):
    ip, ua = extract_client_meta(request)
    result = delete_booking(db, booking_id, actor, ip_address=ip, user_agent=ua)
    db.commit()
    return result
