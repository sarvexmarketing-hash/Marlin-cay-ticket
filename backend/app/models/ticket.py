import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import SoftDeleteMixin, TimestampMixin, UUIDMixin, utcnow


class TicketCategory(Base, UUIDMixin, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "ticket_categories"
    __table_args__ = (
        UniqueConstraint("event_id", "slug", name="uq_ticket_category_event_slug"),
        CheckConstraint("total_allocated >= 0", name="ck_ticket_category_total_nonneg"),
        CheckConstraint("issued_quantity >= 0", name="ck_ticket_category_issued_nonneg"),
        CheckConstraint("issued_quantity <= total_allocated", name="ck_ticket_category_issued_le_total"),
        CheckConstraint("price >= 0", name="ck_ticket_category_price_nonneg"),
    )

    event_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("events.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    slug: Mapped[str] = mapped_column(String(120), nullable=False)
    price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(10), default="INR", nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    benefits: Mapped[List[str]] = mapped_column(JSONB, default=list, nullable=False)
    total_allocated: Mapped[int] = mapped_column(Integer, nullable=False)
    issued_quantity: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    # active | paused | sold_out | archived
    status: Mapped[str] = mapped_column(String(30), default="active", nullable=False, index=True)
    sales_start_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    sales_end_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    event: Mapped["Event"] = relationship("Event", back_populates="ticket_categories")  # type: ignore[name-defined]

    @property
    def remaining_quantity(self) -> int:
        return max(0, self.total_allocated - self.issued_quantity)


class Booking(Base, UUIDMixin, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "bookings"
    __table_args__ = (
        CheckConstraint("subtotal_amount >= 0", name="ck_booking_subtotal_nonneg"),
        CheckConstraint("discount_amount >= 0", name="ck_booking_discount_nonneg"),
        CheckConstraint("final_amount >= 0", name="ck_booking_final_nonneg"),
        CheckConstraint("paid_amount >= 0", name="ck_booking_paid_nonneg"),
    )

    booking_reference: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    event_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("events.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    customer_name: Mapped[str] = mapped_column(String(150), nullable=False)
    customer_phone: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    customer_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    customer_city: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)

    # pending | confirmed | cancelled | refunded
    status: Mapped[str] = mapped_column(String(30), default="pending", nullable=False, index=True)
    # paid | partially_paid | pending | complimentary | refunded
    payment_status: Mapped[str] = mapped_column(String(30), default="pending", nullable=False, index=True)
    # cash | upi | bank_transfer | other
    payment_method: Mapped[str] = mapped_column(String(30), default="upi", nullable=False)

    subtotal_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    discount_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    final_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    paid_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"), nullable=False)
    is_complimentary: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_by_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    confirmed_by_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    confirmed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    cancelled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    cancellation_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    event: Mapped["Event"] = relationship("Event")  # type: ignore[name-defined]
    items: Mapped[List["BookingItem"]] = relationship(
        "BookingItem",
        back_populates="booking",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    tickets: Mapped[List["Ticket"]] = relationship(
        "Ticket",
        back_populates="booking",
        cascade="all, delete-orphan",
        order_by="Ticket.ticket_code",
    )
    payments: Mapped[List["Payment"]] = relationship(
        "Payment",
        back_populates="booking",
        cascade="all, delete-orphan",
        order_by="Payment.paid_at.desc()",
    )


class BookingItem(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "booking_items"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_booking_item_qty_pos"),
        CheckConstraint("unit_price >= 0", name="ck_booking_item_unit_price_nonneg"),
        CheckConstraint("total_price >= 0", name="ck_booking_item_total_price_nonneg"),
    )

    booking_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("bookings.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    category_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("ticket_categories.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    total_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)

    booking: Mapped["Booking"] = relationship("Booking", back_populates="items")
    category: Mapped["TicketCategory"] = relationship("TicketCategory", lazy="selectin")


class Ticket(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "tickets"

    ticket_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    booking_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("bookings.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    booking_item_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("booking_items.id", ondelete="CASCADE"),
        nullable=False,
    )
    event_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("events.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    category_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("ticket_categories.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    attendee_name: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    attendee_phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)

    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    qr_token_encrypted: Mapped[str] = mapped_column(Text, nullable=False)

    # active | used | cancelled | refunded | invalid
    status: Mapped[str] = mapped_column(String(30), default="active", nullable=False, index=True)
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    checked_in_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    checked_in_by_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    reissue_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    booking: Mapped["Booking"] = relationship("Booking", back_populates="tickets")
    event: Mapped["Event"] = relationship("Event")  # type: ignore[name-defined]
    category: Mapped["TicketCategory"] = relationship("TicketCategory", lazy="selectin")


class Payment(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "payments"
    __table_args__ = (CheckConstraint("amount >= 0", name="ck_payment_amount_nonneg"),)

    booking_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("bookings.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    payment_method: Mapped[str] = mapped_column(String(30), nullable=False)
    payment_type: Mapped[str] = mapped_column(String(20), default="payment", nullable=False)  # payment | refund
    reference_number: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    recorded_by_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    paid_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    booking: Mapped["Booking"] = relationship("Booking", back_populates="payments")


class TicketRecord(Base, TimestampMixin):
    """
    Denormalized unified table automatically synchronized via PostgreSQL triggers
    so Supabase Table Editor displays every ticket with customer details, category,
    quantity purchased, attendee name, unique TKT number, payment, and scan status.
    """

    __tablename__ = "ticket_records"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tickets.id", ondelete="CASCADE"),
        primary_key=True,
    )
    ticket_unique_number: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    booking_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("bookings.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    booking_reference: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    customer_name: Mapped[str] = mapped_column(String(150), nullable=False)
    customer_phone: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    customer_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    customer_city: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    attendee_name: Mapped[str] = mapped_column(String(150), nullable=False)
    attendee_phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    event_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False, index=True)
    event_name: Mapped[str] = mapped_column(String(200), nullable=False)
    event_date: Mapped[date] = mapped_column(Date, nullable=False)
    ticket_category: Mapped[str] = mapped_column(String(100), nullable=False)
    quantity_in_booking: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    booking_final_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    booking_paid_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    payment_status: Mapped[str] = mapped_column(String(30), nullable=False)
    payment_method: Mapped[str] = mapped_column(String(30), nullable=False)
    booking_status: Mapped[str] = mapped_column(String(30), nullable=False)
    ticket_status: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    checked_in_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
