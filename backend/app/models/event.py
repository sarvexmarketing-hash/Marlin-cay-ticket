import uuid
from datetime import date, datetime, time
from typing import Any, Dict, List, Optional

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text, Time, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import SoftDeleteMixin, TimestampMixin, UUIDMixin, utcnow


class Event(Base, UUIDMixin, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "events"

    slug: Mapped[str] = mapped_column(String(160), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    subtitle: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    about_content: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    highlights: Mapped[List[Dict[str, Any]]] = mapped_column(JSONB, default=list, nullable=False)
    faqs: Mapped[List[Dict[str, Any]]] = mapped_column(JSONB, default=list, nullable=False)

    event_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)

    venue_name: Mapped[str] = mapped_column(String(200), nullable=False)
    venue_address: Mapped[str] = mapped_column(Text, nullable=False)
    city: Mapped[str] = mapped_column(String(100), nullable=False)
    google_maps_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    google_maps_embed_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    banner_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    organizer_name: Mapped[str] = mapped_column(String(150), nullable=False)
    organizer_phone: Mapped[str] = mapped_column(String(120), nullable=False)
    organizer_whatsapp: Mapped[str] = mapped_column(String(120), nullable=False)
    organizer_email: Mapped[str] = mapped_column(String(255), nullable=False)

    total_capacity: Mapped[int] = mapped_column(Integer, default=500, nullable=False)
    # draft | published | issuance_closed | archived
    status: Mapped[str] = mapped_column(String(32), default="draft", nullable=False, index=True)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    terms_and_conditions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    cancellation_policy: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    privacy_policy: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    entry_instructions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    images: Mapped[List["EventImage"]] = relationship(
        "EventImage",
        back_populates="event",
        cascade="all, delete-orphan",
        order_by="EventImage.display_order",
    )
    announcements: Mapped[List["EventAnnouncement"]] = relationship(
        "EventAnnouncement",
        back_populates="event",
        cascade="all, delete-orphan",
        order_by="EventAnnouncement.published_at.desc()",
    )
    ticket_categories: Mapped[List["TicketCategory"]] = relationship(  # type: ignore[name-defined]
        "TicketCategory",
        back_populates="event",
        cascade="all, delete-orphan",
        order_by="TicketCategory.sort_order",
    )


class EventImage(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "event_images"

    event_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("events.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    image_url: Mapped[str] = mapped_column(Text, nullable=False)
    caption: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    image_type: Mapped[str] = mapped_column(String(30), default="gallery", nullable=False)  # banner | gallery
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    event: Mapped["Event"] = relationship("Event", back_populates="images")


class EventAnnouncement(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "event_announcements"

    event_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("events.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    published_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        server_default=func.now(),
        nullable=False,
    )

    event: Mapped["Event"] = relationship("Event", back_populates="announcements")
