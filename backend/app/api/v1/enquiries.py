from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.exceptions import NotFoundError
from app.core.limiter import limiter
from app.middleware.auth import extract_client_meta, require_permission
from app.models.auth import User
from app.models.base import utcnow
from app.models.event import Event
from app.models.operations import PassEnquiry
from app.models.ticket import TicketCategory
from app.schemas.enquiry import (
    PassEnquiryCreate,
    PassEnquiryListOut,
    PassEnquiryOut,
    PassEnquiryPublicOut,
    PassEnquiryUpdate,
)
from app.services.audit_service import record_audit_log

router = APIRouter(tags=["Pass Enquiries"])


def _to_out(item: PassEnquiry) -> PassEnquiryOut:
    return PassEnquiryOut(
        id=item.id,
        event_id=item.event_id,
        event_name=item.event.name if item.event else None,
        ticket_category_id=item.ticket_category_id,
        customer_name=item.customer_name,
        customer_phone=item.customer_phone,
        customer_email=item.customer_email,
        preferred_category=item.preferred_category or (item.ticket_category.name if item.ticket_category else None),
        requested_quantity=item.requested_quantity,
        notes=item.notes,
        status=item.status,
        handled_by_id=item.handled_by_id,
        handled_by_name=item.handled_by.full_name if item.handled_by else None,
        staff_notes=item.staff_notes,
        contacted_at=item.contacted_at,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


@router.post(
    "/public/enquiries",
    response_model=PassEnquiryPublicOut,
    status_code=status.HTTP_201_CREATED,
)
@limiter.limit("20/minute")
def submit_pass_enquiry(
    request: Request,
    payload: PassEnquiryCreate,
    db: Session = Depends(get_db),
):
    """Public endpoint for visitors to submit a pass callback enquiry (name & mobile number)."""
    event: Optional[Event] = None
    if payload.event_id:
        event = db.scalar(
            select(Event).where(Event.id == payload.event_id, Event.deleted_at.is_(None))
        )
    if not event:
        event = db.scalar(
            select(Event)
            .where(Event.deleted_at.is_(None), Event.status.in_(["published", "issuance_closed"]))
            .order_by(Event.event_date.asc())
        )

    category_name = payload.preferred_category.strip() if payload.preferred_category else None
    category_id = payload.ticket_category_id
    if category_id:
        cat = db.get(TicketCategory, category_id)
        if cat:
            category_name = category_name or cat.name
        else:
            category_id = None

    enquiry = PassEnquiry(
        event_id=event.id if event else None,
        ticket_category_id=category_id,
        customer_name=payload.customer_name,
        customer_phone=payload.customer_phone,
        customer_email=payload.customer_email.strip() if payload.customer_email else None,
        preferred_category=category_name,
        requested_quantity=payload.requested_quantity,
        notes=payload.notes.strip() if payload.notes else None,
        status="new",
    )
    db.add(enquiry)
    db.commit()
    db.refresh(enquiry)

    return PassEnquiryPublicOut(
        id=enquiry.id,
        customer_name=enquiry.customer_name,
        customer_phone=enquiry.customer_phone,
        preferred_category=enquiry.preferred_category,
        requested_quantity=enquiry.requested_quantity,
        status=enquiry.status,
        created_at=enquiry.created_at,
        message="Thank you! Our concierge desk has received your enquiry and will call you shortly.",
    )


@router.get("/enquiries", response_model=PassEnquiryListOut)
def list_pass_enquiries(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("bookings:read")),
):
    """List pass enquiries for the Admin Portal so staff can call customers back."""
    stmt = (
        select(PassEnquiry)
        .options(
            joinedload(PassEnquiry.event),
            joinedload(PassEnquiry.ticket_category),
            joinedload(PassEnquiry.handled_by),
        )
        .order_by(PassEnquiry.created_at.desc())
    )

    if status_filter:
        stmt = stmt.where(PassEnquiry.status == status_filter)
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                PassEnquiry.customer_name.ilike(term),
                PassEnquiry.customer_phone.ilike(term),
                PassEnquiry.customer_email.ilike(term),
                PassEnquiry.preferred_category.ilike(term),
                PassEnquiry.notes.ilike(term),
            )
        )

    rows = db.scalars(stmt).all()

    counts_raw = db.execute(
        select(PassEnquiry.status, func.count(PassEnquiry.id)).group_by(PassEnquiry.status)
    ).all()
    counts = {s: c for s, c in counts_raw}
    total_all = sum(counts.values())

    return PassEnquiryListOut(
        items=[_to_out(r) for r in rows],
        total=total_all,
        new_count=counts.get("new", 0),
        contacted_count=counts.get("contacted", 0),
        converted_count=counts.get("converted", 0),
        closed_count=counts.get("closed", 0),
    )


@router.patch("/enquiries/{enquiry_id}", response_model=PassEnquiryOut)
def update_pass_enquiry(
    enquiry_id: UUID,
    payload: PassEnquiryUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("bookings:write")),
):
    """Update enquiry callback status or staff notes."""
    enquiry = db.scalar(
        select(PassEnquiry)
        .options(
            joinedload(PassEnquiry.event),
            joinedload(PassEnquiry.ticket_category),
            joinedload(PassEnquiry.handled_by),
        )
        .where(PassEnquiry.id == enquiry_id)
    )
    if not enquiry:
        raise NotFoundError("Enquiry not found")

    old_values = {"status": enquiry.status, "staff_notes": enquiry.staff_notes}

    if payload.status is not None:
        enquiry.status = payload.status
        if payload.status in ("contacted", "converted") and not enquiry.contacted_at:
            enquiry.contacted_at = utcnow()
    if payload.staff_notes is not None:
        enquiry.staff_notes = payload.staff_notes.strip() or None

    enquiry.handled_by_id = current_user.id

    ip, ua = extract_client_meta(request)
    record_audit_log(
        db,
        actor_user_id=current_user.id,
        action="enquiry.updated",
        entity_type="pass_enquiry",
        entity_id=str(enquiry.id),
        old_values=old_values,
        new_values={"status": enquiry.status, "staff_notes": enquiry.staff_notes},
        ip_address=ip,
        user_agent=ua,
    )

    db.commit()
    db.refresh(enquiry)
    return _to_out(enquiry)
