from datetime import datetime
from decimal import Decimal
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field


class BookingItemInput(BaseModel):
    category_id: UUID
    quantity: int = Field(..., ge=1, le=100)


class BookingCreate(BaseModel):
    event_id: UUID
    customer_name: str = Field(..., min_length=2, max_length=150)
    customer_phone: str = Field(..., min_length=6, max_length=30)
    customer_email: Optional[EmailStr] = None
    customer_city: Optional[str] = Field(None, max_length=100)
    items: List[BookingItemInput] = Field(..., min_length=1)
    discount_amount: Decimal = Field(Decimal("0.00"), ge=0)
    payment_method: str = Field("upi", pattern="^(cash|upi|bank_transfer|other)$")
    payment_status: str = Field("paid", pattern="^(paid|partially_paid|pending|complimentary|refunded)$")
    paid_amount: Optional[Decimal] = Field(None, ge=0)
    payment_reference: Optional[str] = Field(None, max_length=100)
    is_complimentary: bool = False
    confirm_immediately: bool = True
    notes: Optional[str] = None
    attendee_names: Optional[List[str]] = None


class BookingUpdate(BaseModel):
    customer_name: Optional[str] = Field(None, min_length=2, max_length=150)
    customer_phone: Optional[str] = Field(None, min_length=6, max_length=30)
    customer_email: Optional[EmailStr] = None
    customer_city: Optional[str] = Field(None, max_length=100)
    notes: Optional[str] = None


class PaymentCreate(BaseModel):
    amount: Decimal = Field(..., gt=0)
    payment_method: str = Field(..., pattern="^(cash|upi|bank_transfer|other)$")
    reference_number: Optional[str] = Field(None, max_length=100)
    notes: Optional[str] = None


class PaymentOut(BaseModel):
    id: UUID
    booking_id: UUID
    amount: Decimal
    payment_method: str
    payment_type: str
    reference_number: Optional[str] = None
    notes: Optional[str] = None
    recorded_by_id: UUID
    paid_at: datetime
    created_at: datetime

    model_config = {"from_attributes": True}


class CancelBookingRequest(BaseModel):
    reason: Optional[str] = Field(None, max_length=500)


class RefundBookingRequest(BaseModel):
    refund_amount: Optional[Decimal] = Field(None, ge=0)
    payment_method: str = Field("bank_transfer", pattern="^(cash|upi|bank_transfer|other)$")
    reference_number: Optional[str] = Field(None, max_length=100)
    invalidate_tickets: bool = True
    reason: Optional[str] = Field(None, max_length=500)


class BookingItemOut(BaseModel):
    id: UUID
    category_id: UUID
    category_name: Optional[str] = None
    quantity: int
    unit_price: Decimal
    total_price: Decimal

    model_config = {"from_attributes": True}


class TicketOut(BaseModel):
    id: UUID
    ticket_code: str
    booking_id: UUID
    event_id: UUID
    category_id: UUID
    category_name: Optional[str] = None
    attendee_name: Optional[str] = None
    attendee_phone: Optional[str] = None
    status: str
    issued_at: datetime
    checked_in_at: Optional[datetime] = None
    reissue_count: int
    created_at: datetime

    model_config = {"from_attributes": True}


class BookingOut(BaseModel):
    id: UUID
    booking_reference: str
    event_id: UUID
    event_name: Optional[str] = None
    customer_name: str
    customer_phone: str
    customer_email: Optional[str] = None
    customer_city: Optional[str] = None
    status: str
    payment_status: str
    payment_method: str
    subtotal_amount: Decimal
    discount_amount: Decimal
    final_amount: Decimal
    paid_amount: Decimal
    is_complimentary: bool
    notes: Optional[str] = None
    confirmed_at: Optional[datetime] = None
    cancelled_at: Optional[datetime] = None
    cancellation_reason: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    items: List[BookingItemOut] = []

    model_config = {"from_attributes": True}


class BookingDetailOut(BookingOut):
    tickets: List[TicketOut] = []
    payments: List[PaymentOut] = []


class PublicTicketVerifyOut(BaseModel):
    valid: bool
    ticket_code: str
    event_name: str
    event_date: str
    venue_name: str
    ticket_category: str
    status: str
    message: str
