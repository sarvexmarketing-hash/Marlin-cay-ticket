from datetime import datetime, timezone
from typing import Dict, Optional
import uuid

from sqlalchemy import select, update
from sqlalchemy.orm import Session, selectinload

from app.core.security import hash_token
from app.models.auth import User
from app.models.operations import CheckIn, Scanner
from app.models.ticket import Booking, BookingItem, Ticket, TicketCategory
from app.schemas.scanner import (
    ScanBookedItemSummary,
    ScanRequest,
    ScanResponse,
    ScanSiblingTicketSummary,
)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _build_booking_context(db: Session, booking: Optional[Booking]) -> Dict[str, object]:
    if not booking:
        return {}
    loaded = db.scalar(
        select(Booking)
        .options(
            selectinload(Booking.items).selectinload(BookingItem.category),
            selectinload(Booking.tickets).selectinload(Ticket.category),
        )
        .where(Booking.id == booking.id)
    )
    if not loaded:
        return {}

    items_summary = [
        ScanBookedItemSummary(
            category_name=item.category.name if item.category else "Pass",
            quantity=item.quantity,
        )
        for item in loaded.items
    ]
    sibling_tickets = [
        ScanSiblingTicketSummary(
            ticket_code=t.ticket_code,
            category_name=t.category.name if t.category else "Pass",
            attendee_name=t.attendee_name,
            status=t.status,
            checked_in_at=t.checked_in_at,
        )
        for t in loaded.tickets
    ]
    checked_in_count = sum(1 for t in loaded.tickets if t.status == "used")
    return {
        "customer_name": loaded.customer_name,
        "customer_phone": loaded.customer_phone,
        "payment_status": loaded.payment_status,
        "is_complimentary": loaded.is_complimentary,
        "final_amount": loaded.final_amount,
        "paid_amount": loaded.paid_amount,
        "booking_total_tickets": len(loaded.tickets),
        "booking_checked_in_count": checked_in_count,
        "booking_items": items_summary,
        "booking_tickets": sibling_tickets,
    }


def process_qr_scan(
    db: Session,
    payload: ScanRequest,
    operator: User,
    *,
    commit_checkin: bool = True,
) -> ScanResponse:
    """
    Validate and atomically check in a QR ticket.
    Only the backend authorizes entry; atomic conditional UPDATE guarantees
    two concurrent scanners cannot admit the same ticket simultaneously.
    """
    now = _utcnow()
    raw_token = payload.qr_token.strip()
    token_prefix = raw_token[:12]

    scanner: Optional[Scanner] = None
    if payload.scanner_id:
        scanner = db.get(Scanner, payload.scanner_id)
        if scanner:
            scanner.last_active_at = now

    if raw_token.upper().startswith("TKT-"):
        ticket = db.scalar(
            select(Ticket).where(Ticket.ticket_code == raw_token.upper())
        )
    else:
        token_hash = hash_token(raw_token)
        ticket = db.scalar(select(Ticket).where(Ticket.token_hash == token_hash))
    if not ticket:
        checkin = CheckIn(
            ticket_id=None,
            event_id=payload.event_id,
            scanner_id=scanner.id if scanner else None,
            scanned_by_id=operator.id,
            result="invalid",
            raw_token_prefix=token_prefix,
            gate_name=payload.gate_name or (scanner.gate_name if scanner else None),
            notes="Unknown QR token",
            scanned_at=now,
        )
        db.add(checkin)
        db.flush()
        return ScanResponse(
            status="INVALID_TICKET",
            result="invalid",
            message="INVALID OR UNRECOGNIZED TICKET",
        )

    booking = db.get(Booking, ticket.booking_id)
    category = db.get(TicketCategory, ticket.category_id)
    cat_name = category.name if category else "Pass"
    booking_ref = booking.booking_reference if booking else None

    if ticket.event_id != payload.event_id:
        checkin = CheckIn(
            ticket_id=ticket.id,
            event_id=payload.event_id,
            scanner_id=scanner.id if scanner else None,
            scanned_by_id=operator.id,
            result="wrong_event",
            raw_token_prefix=token_prefix,
            gate_name=payload.gate_name or (scanner.gate_name if scanner else None),
            notes=f"Ticket belongs to event {ticket.event_id}",
            scanned_at=now,
        )
        db.add(checkin)
        db.flush()
        return ScanResponse(
            status="INVALID_TICKET",
            result="wrong_event",
            message="TICKET BELONGS TO A DIFFERENT EVENT",
            ticket_id=ticket.id,
            ticket_code=ticket.ticket_code,
            booking_reference=booking_ref,
            attendee_name=ticket.attendee_name,
            ticket_category=cat_name,
            **_build_booking_context(db, booking),
        )

    if ticket.status in ("cancelled", "refunded", "invalid"):
        checkin = CheckIn(
            ticket_id=ticket.id,
            event_id=ticket.event_id,
            scanner_id=scanner.id if scanner else None,
            scanned_by_id=operator.id,
            result=ticket.status,
            raw_token_prefix=token_prefix,
            gate_name=payload.gate_name or (scanner.gate_name if scanner else None),
            notes=f"Ticket status is {ticket.status}",
            scanned_at=now,
        )
        db.add(checkin)
        db.flush()
        return ScanResponse(
            status="INVALID_TICKET",
            result=ticket.status,
            message=f"INVALID OR {ticket.status.upper()} TICKET",
            ticket_id=ticket.id,
            ticket_code=ticket.ticket_code,
            booking_reference=booking_ref,
            attendee_name=ticket.attendee_name,
            ticket_category=cat_name,
            **_build_booking_context(db, booking),
        )

    if not commit_checkin:
        if ticket.status == "used":
            prev_op = db.get(User, ticket.checked_in_by_id) if ticket.checked_in_by_id else None
            return ScanResponse(
                status="ALREADY_SCANNED",
                result="already_used",
                message="ALREADY SCANNED",
                ticket_id=ticket.id,
                ticket_code=ticket.ticket_code,
                booking_reference=booking_ref,
                attendee_name=ticket.attendee_name,
                ticket_category=cat_name,
                previous_checkin_timestamp=ticket.checked_in_at,
                previous_operator_name=prev_op.full_name if prev_op else None,
                **_build_booking_context(db, booking),
            )
        return ScanResponse(
            status="VALID_TICKET",
            result="valid",
            message="VALID TICKET (PREVIEW)",
            ticket_id=ticket.id,
            ticket_code=ticket.ticket_code,
            booking_reference=booking_ref,
            attendee_name=ticket.attendee_name,
            ticket_category=cat_name,
            **_build_booking_context(db, booking),
        )

    # Atomic conditional update prevents concurrent duplicate entry
    stmt = (
        update(Ticket)
        .where(Ticket.id == ticket.id, Ticket.status == "active")
        .values(
            status="used",
            checked_in_at=now,
            checked_in_by_id=operator.id,
            updated_at=now,
        )
        .returning(Ticket.id)
    )
    updated_id: Optional[uuid.UUID] = db.execute(stmt).scalar_one_or_none()

    if updated_id is not None:
        checkin = CheckIn(
            ticket_id=ticket.id,
            event_id=ticket.event_id,
            scanner_id=scanner.id if scanner else None,
            scanned_by_id=operator.id,
            result="valid",
            raw_token_prefix=token_prefix,
            gate_name=payload.gate_name or (scanner.gate_name if scanner else None),
            scanned_at=now,
        )
        db.add(checkin)
        db.flush()
        db.expire_all()
        return ScanResponse(
            status="VALID_TICKET",
            result="valid",
            message="VALID TICKET — ENTRY AUTHORIZED",
            ticket_id=ticket.id,
            ticket_code=ticket.ticket_code,
            booking_reference=booking_ref,
            attendee_name=ticket.attendee_name,
            ticket_category=cat_name,
            entry_timestamp=now,
            **_build_booking_context(db, booking),
        )

    # Row was already updated by an earlier scan or concurrent transaction
    db.expire(ticket)
    fresh_ticket = db.get(Ticket, ticket.id)
    prev_op = (
        db.get(User, fresh_ticket.checked_in_by_id)
        if fresh_ticket and fresh_ticket.checked_in_by_id
        else None
    )
    checkin = CheckIn(
        ticket_id=ticket.id,
        event_id=ticket.event_id,
        scanner_id=scanner.id if scanner else None,
        scanned_by_id=operator.id,
        result="already_used",
        raw_token_prefix=token_prefix,
        gate_name=payload.gate_name or (scanner.gate_name if scanner else None),
        notes="Duplicate scan rejected",
        scanned_at=now,
    )
    db.add(checkin)
    db.flush()
    return ScanResponse(
        status="ALREADY_SCANNED",
        result="already_used",
        message="ALREADY SCANNED — ENTRY DENIED",
        ticket_id=ticket.id,
        ticket_code=ticket.ticket_code,
        booking_reference=booking_ref,
        attendee_name=ticket.attendee_name,
        ticket_category=cat_name,
        previous_checkin_timestamp=fresh_ticket.checked_in_at if fresh_ticket else None,
        previous_operator_name=prev_op.full_name if prev_op else None,
        **_build_booking_context(db, booking),
    )
