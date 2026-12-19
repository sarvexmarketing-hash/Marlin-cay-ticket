import re
import secrets
from datetime import datetime, timezone
from pathlib import Path
from typing import List
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import AppException, ConflictError, NotFoundError
from app.core.limiter import limiter
from app.middleware.auth import extract_client_meta, require_permission
from app.models.auth import User
from app.models.event import Event, EventAnnouncement, EventImage
from app.models.ticket import Booking, Ticket, TicketCategory
from app.schemas.booking import PublicTicketVerifyOut
from app.schemas.event import (
    EventAnnouncementCreate,
    EventAnnouncementOut,
    EventAnnouncementUpdate,
    EventCreate,
    EventImageOut,
    EventOut,
    EventUpdate,
    TicketCategoryCreate,
    TicketCategoryOut,
    TicketCategoryUpdate,
)
from app.services.audit_service import record_audit_log

router = APIRouter(tags=["Events & Public"])

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or f"item-{secrets.token_hex(3)}"


def _load_event_full(db: Session, event_id: UUID) -> Event | None:
    return db.scalar(
        select(Event)
        .options(
            selectinload(Event.images),
            selectinload(Event.announcements),
            selectinload(Event.ticket_categories),
        )
        .where(Event.id == event_id, Event.deleted_at.is_(None))
    )


def _filter_active_categories(event: Event) -> Event:
    event.ticket_categories = [
        c for c in event.ticket_categories if c.deleted_at is None and c.status != "archived"
    ]
    event.ticket_categories.sort(key=lambda c: c.sort_order)
    return event


# ==============================================================================
# PUBLIC ENDPOINTS (No auth required — zero sensitive customer data exposed)
# ==============================================================================


@router.get("/public/events/active", response_model=EventOut)
def get_active_public_event(db: Session = Depends(get_db)):
    event = db.scalar(
        select(Event)
        .options(
            selectinload(Event.images),
            selectinload(Event.announcements),
            selectinload(Event.ticket_categories),
        )
        .where(
            Event.deleted_at.is_(None),
            Event.status.in_(["published", "issuance_closed"]),
        )
        .order_by(Event.is_featured.desc(), Event.event_date.asc())
        .limit(1)
    )
    if not event:
        raise NotFoundError("No active published event is currently available")
    event.announcements = [a for a in event.announcements if a.is_active]
    return _filter_active_categories(event)


@router.get("/public/events/{slug}", response_model=EventOut)
def get_public_event_by_slug(slug: str, db: Session = Depends(get_db)):
    event = db.scalar(
        select(Event)
        .options(
            selectinload(Event.images),
            selectinload(Event.announcements),
            selectinload(Event.ticket_categories),
        )
        .where(
            Event.slug == slug,
            Event.deleted_at.is_(None),
            Event.status.in_(["published", "issuance_closed"]),
        )
    )
    if not event:
        raise NotFoundError("Event not found")
    event.announcements = [a for a in event.announcements if a.is_active]
    return _filter_active_categories(event)


@router.get("/public/tickets/verify/{ticket_code}", response_model=PublicTicketVerifyOut)
@limiter.limit("30/minute")
def verify_ticket_public(request: Request, ticket_code: str, db: Session = Depends(get_db)):
    """
    Public verification by Ticket ID.
    Returns ONLY safe public metadata (never exposes customer email, phone, or marks used).
    """
    normalized = ticket_code.strip().upper()
    ticket = db.scalar(select(Ticket).where(Ticket.ticket_code == normalized))
    if not ticket:
        raise NotFoundError("Ticket ID not found")

    event = db.get(Event, ticket.event_id)
    category = db.get(TicketCategory, ticket.category_id)

    is_valid = ticket.status == "active"
    status_messages = {
        "active": "Authentic and active pass ready for venue entry.",
        "used": "Authentic pass — already checked in at the venue.",
        "cancelled": "This pass has been cancelled and is no longer valid for entry.",
        "refunded": "This pass has been refunded and is no longer valid for entry.",
        "invalid": "This pass has been marked invalid.",
    }
    return PublicTicketVerifyOut(
        valid=is_valid,
        ticket_code=ticket.ticket_code,
        event_name=event.name if event else "Event",
        event_date=event.event_date.strftime("%d %B %Y") if event else "",
        venue_name=f"{event.venue_name}, {event.city}" if event else "",
        ticket_category=category.name if category else "Pass",
        status=ticket.status,
        message=status_messages.get(ticket.status, "Pass status checked."),
    )


# ==============================================================================
# ADMIN EVENT MANAGEMENT
# ==============================================================================


@router.get("/events", response_model=List[EventOut])
def list_events(
    _: User = Depends(require_permission("events:read")),
    db: Session = Depends(get_db),
):
    events = db.scalars(
        select(Event)
        .options(
            selectinload(Event.images),
            selectinload(Event.announcements),
            selectinload(Event.ticket_categories),
        )
        .where(Event.deleted_at.is_(None))
        .order_by(Event.event_date.desc(), Event.created_at.desc())
    ).all()
    return [_filter_active_categories(e) for e in events]


@router.post("/events", response_model=EventOut, status_code=status.HTTP_201_CREATED)
def create_event(
    request: Request,
    payload: EventCreate,
    actor: User = Depends(require_permission("events:write")),
    db: Session = Depends(get_db),
):
    slug = _slugify(payload.slug or payload.name)
    if db.scalar(select(Event).where(Event.slug == slug)):
        slug = f"{slug}-{secrets.token_hex(2)}"

    event = Event(
        slug=slug,
        name=payload.name.strip(),
        subtitle=payload.subtitle,
        description=payload.description,
        about_content=payload.about_content,
        highlights=[h.model_dump() for h in payload.highlights],
        faqs=[f.model_dump() for f in payload.faqs],
        event_date=payload.event_date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        venue_name=payload.venue_name,
        venue_address=payload.venue_address,
        city=payload.city,
        google_maps_url=payload.google_maps_url,
        google_maps_embed_url=payload.google_maps_embed_url,
        banner_url=payload.banner_url,
        organizer_name=payload.organizer_name,
        organizer_phone=payload.organizer_phone,
        organizer_whatsapp=payload.organizer_whatsapp,
        organizer_email=str(payload.organizer_email),
        total_capacity=payload.total_capacity,
        status=payload.status,
        is_featured=payload.is_featured,
        terms_and_conditions=payload.terms_and_conditions,
        cancellation_policy=payload.cancellation_policy,
        privacy_policy=payload.privacy_policy,
        entry_instructions=payload.entry_instructions,
    )
    db.add(event)
    db.flush()

    ip, ua = extract_client_meta(request)
    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="event.create",
        entity_type="event",
        entity_id=str(event.id),
        new_values={"name": event.name, "slug": event.slug, "status": event.status},
        ip_address=ip,
        user_agent=ua,
    )
    db.commit()
    return _load_event_full(db, event.id)


@router.get("/events/{event_id}", response_model=EventOut)
def get_event(
    event_id: UUID,
    _: User = Depends(require_permission("events:read")),
    db: Session = Depends(get_db),
):
    event = _load_event_full(db, event_id)
    if not event:
        raise NotFoundError("Event not found")
    return _filter_active_categories(event)


@router.patch("/events/{event_id}", response_model=EventOut)
def update_event(
    request: Request,
    event_id: UUID,
    payload: EventUpdate,
    actor: User = Depends(require_permission("events:write")),
    db: Session = Depends(get_db),
):
    event = db.scalar(select(Event).where(Event.id == event_id, Event.deleted_at.is_(None)))
    if not event:
        raise NotFoundError("Event not found")

    update_data = payload.model_dump(exclude_unset=True)
    old_values = {k: str(getattr(event, k)) for k in update_data.keys() if hasattr(event, k)}
    for key, val in update_data.items():
        if key == "organizer_email" and val is not None:
            val = str(val)
        setattr(event, key, val)

    ip, ua = extract_client_meta(request)
    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="event.update",
        entity_type="event",
        entity_id=str(event.id),
        old_values=old_values,
        new_values={k: str(v) for k, v in update_data.items()},
        ip_address=ip,
        user_agent=ua,
    )
    db.commit()
    return _filter_active_categories(_load_event_full(db, event.id))  # type: ignore[arg-type]


def _transition_event_status(
    db: Session,
    event_id: UUID,
    new_status: str,
    actor: User,
    request: Request,
) -> EventOut:
    event = db.scalar(select(Event).where(Event.id == event_id, Event.deleted_at.is_(None)))
    if not event:
        raise NotFoundError("Event not found")
    old_status = event.status
    event.status = new_status

    ip, ua = extract_client_meta(request)
    record_audit_log(
        db,
        actor_user_id=actor.id,
        action=f"event.status.{new_status}",
        entity_type="event",
        entity_id=str(event.id),
        old_values={"status": old_status},
        new_values={"status": new_status},
        ip_address=ip,
        user_agent=ua,
    )
    db.commit()
    return _filter_active_categories(_load_event_full(db, event.id))  # type: ignore[arg-type]


@router.post("/events/{event_id}/publish", response_model=EventOut)
def publish_event(
    request: Request,
    event_id: UUID,
    actor: User = Depends(require_permission("events:publish")),
    db: Session = Depends(get_db),
):
    return _transition_event_status(db, event_id, "published", actor, request)


@router.post("/events/{event_id}/unpublish", response_model=EventOut)
def unpublish_event(
    request: Request,
    event_id: UUID,
    actor: User = Depends(require_permission("events:publish")),
    db: Session = Depends(get_db),
):
    return _transition_event_status(db, event_id, "draft", actor, request)


@router.post("/events/{event_id}/close-issuance", response_model=EventOut)
def close_event_issuance(
    request: Request,
    event_id: UUID,
    actor: User = Depends(require_permission("events:publish")),
    db: Session = Depends(get_db),
):
    return _transition_event_status(db, event_id, "issuance_closed", actor, request)


@router.post("/events/{event_id}/archive", response_model=EventOut)
def archive_event(
    request: Request,
    event_id: UUID,
    actor: User = Depends(require_permission("events:publish")),
    db: Session = Depends(get_db),
):
    return _transition_event_status(db, event_id, "archived", actor, request)


@router.post("/events/{event_id}/upload-image", response_model=EventImageOut, status_code=status.HTTP_201_CREATED)
async def upload_event_image(
    event_id: UUID,
    file: UploadFile = File(...),
    image_type: str = Form("gallery"),
    caption: str | None = Form(None),
    display_order: int = Form(0),
    actor: User = Depends(require_permission("events:write")),
    db: Session = Depends(get_db),
):
    event = db.scalar(select(Event).where(Event.id == event_id, Event.deleted_at.is_(None)))
    if not event:
        raise NotFoundError("Event not found")
    if image_type not in ("banner", "gallery"):
        raise AppException("image_type must be 'banner' or 'gallery'")
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise AppException("Unsupported image format. Allowed: JPEG, PNG, WebP")

    settings = get_settings()
    content = await file.read()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise AppException(f"File exceeds max size of {settings.MAX_UPLOAD_SIZE_MB}MB")

    # Verify magic bytes
    is_jpeg = content[:3] == b"\xff\xd8\xff"
    is_png = content[:8] == b"\x89PNG\r\n\x1a\n"
    is_webp = content[:4] == b"RIFF" and content[8:12] == b"WEBP"
    if not (is_jpeg or is_png or is_webp):
        raise AppException("File content does not match an allowed image signature")

    ext = ALLOWED_IMAGE_TYPES[file.content_type]
    upload_dir = Path(settings.UPLOAD_DIR) / "events" / str(event.id)
    upload_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{image_type}_{secrets.token_hex(8)}{ext}"
    dest = upload_dir / filename
    dest.write_bytes(content)

    public_url = f"/uploads/events/{event.id}/{filename}"
    if image_type == "banner":
        event.banner_url = public_url

    img = EventImage(
        event_id=event.id,
        image_url=public_url,
        caption=caption,
        image_type=image_type,
        display_order=display_order,
    )
    db.add(img)
    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="event.image_upload",
        entity_type="event",
        entity_id=str(event.id),
        new_values={"image_url": public_url, "image_type": image_type},
    )
    db.commit()
    db.refresh(img)
    return img


@router.delete("/events/{event_id}/images/{image_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event_image(
    event_id: UUID,
    image_id: UUID,
    actor: User = Depends(require_permission("events:write")),
    db: Session = Depends(get_db),
):
    img = db.scalar(
        select(EventImage).where(EventImage.id == image_id, EventImage.event_id == event_id)
    )
    if not img:
        raise NotFoundError("Event image not found")
    if img.image_type == "banner":
        event = db.get(Event, event_id)
        if event and event.banner_url == img.image_url:
            event.banner_url = None
    db.delete(img)
    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="event.image_delete",
        entity_type="event_image",
        entity_id=str(image_id),
    )
    db.commit()


@router.post("/events/{event_id}/announcements", response_model=EventAnnouncementOut, status_code=status.HTTP_201_CREATED)
def create_announcement(
    event_id: UUID,
    payload: EventAnnouncementCreate,
    actor: User = Depends(require_permission("events:write")),
    db: Session = Depends(get_db),
):
    event = db.scalar(select(Event).where(Event.id == event_id, Event.deleted_at.is_(None)))
    if not event:
        raise NotFoundError("Event not found")
    ann = EventAnnouncement(
        event_id=event.id,
        title=payload.title.strip(),
        content=payload.content.strip(),
        is_active=payload.is_active,
    )
    db.add(ann)
    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="event.announcement_create",
        entity_type="event_announcement",
        entity_id=str(event.id),
        new_values={"title": ann.title},
    )
    db.commit()
    db.refresh(ann)
    return ann


@router.patch("/events/{event_id}/announcements/{ann_id}", response_model=EventAnnouncementOut)
def update_announcement(
    event_id: UUID,
    ann_id: UUID,
    payload: EventAnnouncementUpdate,
    actor: User = Depends(require_permission("events:write")),
    db: Session = Depends(get_db),
):
    ann = db.scalar(
        select(EventAnnouncement).where(
            EventAnnouncement.id == ann_id, EventAnnouncement.event_id == event_id
        )
    )
    if not ann:
        raise NotFoundError("Announcement not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(ann, k, v)
    db.commit()
    db.refresh(ann)
    return ann


@router.delete("/events/{event_id}/announcements/{ann_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_announcement(
    event_id: UUID,
    ann_id: UUID,
    _: User = Depends(require_permission("events:write")),
    db: Session = Depends(get_db),
):
    ann = db.scalar(
        select(EventAnnouncement).where(
            EventAnnouncement.id == ann_id, EventAnnouncement.event_id == event_id
        )
    )
    if not ann:
        raise NotFoundError("Announcement not found")
    db.delete(ann)
    db.commit()


# ==============================================================================
# TICKET CATEGORY MANAGEMENT
# ==============================================================================


@router.get("/events/{event_id}/categories", response_model=List[TicketCategoryOut])
def list_categories(
    event_id: UUID,
    _: User = Depends(require_permission("categories:read")),
    db: Session = Depends(get_db),
):
    cats = db.scalars(
        select(TicketCategory)
        .where(TicketCategory.event_id == event_id, TicketCategory.deleted_at.is_(None))
        .order_by(TicketCategory.sort_order, TicketCategory.created_at)
    ).all()
    return cats


@router.post("/events/{event_id}/categories", response_model=TicketCategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(
    request: Request,
    event_id: UUID,
    payload: TicketCategoryCreate,
    actor: User = Depends(require_permission("categories:write")),
    db: Session = Depends(get_db),
):
    event = db.scalar(select(Event).where(Event.id == event_id, Event.deleted_at.is_(None)))
    if not event:
        raise NotFoundError("Event not found")

    slug = _slugify(payload.slug or payload.name)
    exists = db.scalar(
        select(TicketCategory).where(
            TicketCategory.event_id == event_id,
            TicketCategory.slug == slug,
            TicketCategory.deleted_at.is_(None),
        )
    )
    if exists:
        raise ConflictError(f"Category with slug '{slug}' already exists for this event")

    cat = TicketCategory(
        event_id=event.id,
        name=payload.name.strip(),
        slug=slug,
        price=payload.price,
        currency=payload.currency,
        description=payload.description,
        benefits=payload.benefits,
        total_allocated=payload.total_allocated,
        issued_quantity=0,
        status=payload.status,
        sales_start_at=payload.sales_start_at,
        sales_end_at=payload.sales_end_at,
        sort_order=payload.sort_order,
    )
    db.add(cat)
    db.flush()

    ip, ua = extract_client_meta(request)
    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="category.create",
        entity_type="ticket_category",
        entity_id=str(cat.id),
        new_values={"name": cat.name, "price": str(cat.price), "total_allocated": cat.total_allocated},
        ip_address=ip,
        user_agent=ua,
    )
    db.commit()
    db.refresh(cat)
    return cat


@router.patch("/categories/{category_id}", response_model=TicketCategoryOut)
def update_category(
    request: Request,
    category_id: UUID,
    payload: TicketCategoryUpdate,
    actor: User = Depends(require_permission("categories:write")),
    db: Session = Depends(get_db),
):
    cat = db.scalar(
        select(TicketCategory)
        .where(TicketCategory.id == category_id, TicketCategory.deleted_at.is_(None))
        .with_for_update()
    )
    if not cat:
        raise NotFoundError("Ticket category not found")

    if payload.total_allocated is not None and payload.total_allocated < cat.issued_quantity:
        raise ConflictError(
            f"Cannot reduce allocated quantity ({payload.total_allocated}) below already issued tickets ({cat.issued_quantity})"
        )

    update_data = payload.model_dump(exclude_unset=True)
    old_values = {k: str(getattr(cat, k)) for k in update_data.keys() if hasattr(cat, k)}
    for k, v in update_data.items():
        setattr(cat, k, v)

    if cat.issued_quantity >= cat.total_allocated and cat.status == "active":
        cat.status = "sold_out"
    elif cat.issued_quantity < cat.total_allocated and cat.status == "sold_out":
        cat.status = "active"

    ip, ua = extract_client_meta(request)
    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="category.update",
        entity_type="ticket_category",
        entity_id=str(cat.id),
        old_values=old_values,
        new_values={k: str(v) for k, v in update_data.items()},
        ip_address=ip,
        user_agent=ua,
    )
    db.commit()
    db.refresh(cat)
    return cat


@router.delete("/categories/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(
    request: Request,
    category_id: UUID,
    actor: User = Depends(require_permission("categories:write")),
    db: Session = Depends(get_db),
):
    cat = db.scalar(
        select(TicketCategory).where(TicketCategory.id == category_id, TicketCategory.deleted_at.is_(None))
    )
    if not cat:
        raise NotFoundError("Ticket category not found")
    if cat.issued_quantity > 0:
        raise ConflictError("Cannot delete category with already issued tickets; archive it instead")

    cat.status = "archived"
    cat.deleted_at = datetime.now(timezone.utc)
    ip, ua = extract_client_meta(request)
    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="category.delete",
        entity_type="ticket_category",
        entity_id=str(cat.id),
        ip_address=ip,
        user_agent=ua,
    )
    db.commit()
