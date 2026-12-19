from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class PassEnquiryCreate(BaseModel):
    event_id: Optional[UUID] = None
    ticket_category_id: Optional[UUID] = None
    customer_name: str = Field(..., min_length=2, max_length=150)
    customer_phone: str = Field(..., min_length=7, max_length=32)
    customer_email: Optional[str] = Field(default=None, max_length=255)
    preferred_category: Optional[str] = Field(default=None, max_length=120)
    requested_quantity: int = Field(default=1, ge=1, le=50)
    notes: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("customer_name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        val = v.strip()
        if len(val) < 2:
            raise ValueError("Please enter your full name")
        return val

    @field_validator("customer_phone")
    @classmethod
    def clean_phone(cls, v: str) -> str:
        digits = "".join(ch for ch in v if ch.isdigit())
        if len(digits) < 7 or len(digits) > 15:
            raise ValueError("Please enter a valid mobile number")
        return v.strip()


class PassEnquiryPublicOut(BaseModel):
    id: UUID
    customer_name: str
    customer_phone: str
    preferred_category: Optional[str] = None
    requested_quantity: int
    status: str
    created_at: datetime
    message: str


class PassEnquiryUpdate(BaseModel):
    status: Optional[Literal["new", "contacted", "converted", "closed"]] = None
    staff_notes: Optional[str] = Field(default=None, max_length=1500)


class PassEnquiryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    event_id: Optional[UUID] = None
    event_name: Optional[str] = None
    ticket_category_id: Optional[UUID] = None
    customer_name: str
    customer_phone: str
    customer_email: Optional[str] = None
    preferred_category: Optional[str] = None
    requested_quantity: int
    notes: Optional[str] = None
    status: str
    handled_by_id: Optional[UUID] = None
    handled_by_name: Optional[str] = None
    staff_notes: Optional[str] = None
    contacted_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class PassEnquiryListOut(BaseModel):
    items: list[PassEnquiryOut]
    total: int
    new_count: int
    contacted_count: int
    converted_count: int
    closed_count: int
