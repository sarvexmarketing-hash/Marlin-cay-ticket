from datetime import date, datetime, time
from decimal import Decimal
from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field


class HighlightItem(BaseModel):
    title: str
    description: str
    icon: str = "sparkles"


class FaqItem(BaseModel):
    question: str
    answer: str


class EventImageCreate(BaseModel):
    image_url: str = Field(..., min_length=1)
    caption: Optional[str] = Field(None, max_length=255)
    image_type: str = Field("gallery", pattern="^(banner|gallery)$")
    display_order: int = 0


class EventImageOut(BaseModel):
    id: UUID
    event_id: UUID
    image_url: str
    caption: Optional[str] = None
    image_type: str
    display_order: int
    created_at: datetime

    model_config = {"from_attributes": True}


class EventAnnouncementCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    content: str = Field(..., min_length=2)
    is_active: bool = True


class EventAnnouncementUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=200)
    content: Optional[str] = Field(None, min_length=2)
    is_active: Optional[bool] = None


class EventAnnouncementOut(BaseModel):
    id: UUID
    event_id: UUID
    title: str
    content: str
    is_active: bool
    published_at: datetime

    model_config = {"from_attributes": True}


class TicketCategoryCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    slug: Optional[str] = Field(None, max_length=120)
    price: Decimal = Field(..., ge=0)
    currency: str = Field("INR", min_length=3, max_length=10)
    description: Optional[str] = None
    benefits: List[str] = []
    total_allocated: int = Field(..., ge=0)
    status: str = Field("active", pattern="^(active|paused|sold_out|archived)$")
    sales_start_at: Optional[datetime] = None
    sales_end_at: Optional[datetime] = None
    sort_order: int = 0


class TicketCategoryUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    price: Optional[Decimal] = Field(None, ge=0)
    currency: Optional[str] = Field(None, min_length=3, max_length=10)
    description: Optional[str] = None
    benefits: Optional[List[str]] = None
    total_allocated: Optional[int] = Field(None, ge=0)
    status: Optional[str] = Field(None, pattern="^(active|paused|sold_out|archived)$")
    sales_start_at: Optional[datetime] = None
    sales_end_at: Optional[datetime] = None
    sort_order: Optional[int] = None


class TicketCategoryOut(BaseModel):
    id: UUID
    event_id: UUID
    name: str
    slug: str
    price: Decimal
    currency: str
    description: Optional[str] = None
    benefits: List[str] = []
    total_allocated: int
    issued_quantity: int
    remaining_quantity: int
    status: str
    sales_start_at: Optional[datetime] = None
    sales_end_at: Optional[datetime] = None
    sort_order: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class EventCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=200)
    slug: Optional[str] = Field(None, max_length=160)
    subtitle: Optional[str] = Field(None, max_length=300)
    description: str = Field(..., min_length=5)
    about_content: Optional[str] = None
    highlights: List[HighlightItem] = []
    faqs: List[FaqItem] = []
    event_date: date
    start_time: time
    end_time: time
    venue_name: str = Field(..., min_length=2, max_length=200)
    venue_address: str = Field(..., min_length=5)
    city: str = Field(..., min_length=2, max_length=100)
    google_maps_url: Optional[str] = None
    google_maps_embed_url: Optional[str] = None
    banner_url: Optional[str] = None
    organizer_name: str = Field(..., min_length=2, max_length=150)
    organizer_phone: str = Field(..., min_length=5, max_length=120)
    organizer_whatsapp: str = Field(..., min_length=5, max_length=120)
    organizer_email: EmailStr
    total_capacity: int = Field(500, ge=1)
    status: str = Field("draft", pattern="^(draft|published|issuance_closed|archived)$")
    is_featured: bool = True
    terms_and_conditions: Optional[str] = None
    cancellation_policy: Optional[str] = None
    privacy_policy: Optional[str] = None
    entry_instructions: Optional[str] = None


class EventUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=200)
    subtitle: Optional[str] = Field(None, max_length=300)
    description: Optional[str] = None
    about_content: Optional[str] = None
    highlights: Optional[List[Dict[str, Any]]] = None
    faqs: Optional[List[Dict[str, Any]]] = None
    event_date: Optional[date] = None
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    venue_name: Optional[str] = Field(None, max_length=200)
    venue_address: Optional[str] = None
    city: Optional[str] = Field(None, max_length=100)
    google_maps_url: Optional[str] = None
    google_maps_embed_url: Optional[str] = None
    banner_url: Optional[str] = None
    organizer_name: Optional[str] = Field(None, max_length=150)
    organizer_phone: Optional[str] = Field(None, max_length=120)
    organizer_whatsapp: Optional[str] = Field(None, max_length=120)
    organizer_email: Optional[EmailStr] = None
    total_capacity: Optional[int] = Field(None, ge=1)
    is_featured: Optional[bool] = None
    terms_and_conditions: Optional[str] = None
    cancellation_policy: Optional[str] = None
    privacy_policy: Optional[str] = None
    entry_instructions: Optional[str] = None


class EventOut(BaseModel):
    id: UUID
    slug: str
    name: str
    subtitle: Optional[str] = None
    description: str
    about_content: Optional[str] = None
    highlights: List[Dict[str, Any]] = []
    faqs: List[Dict[str, Any]] = []
    event_date: date
    start_time: time
    end_time: time
    venue_name: str
    venue_address: str
    city: str
    google_maps_url: Optional[str] = None
    google_maps_embed_url: Optional[str] = None
    banner_url: Optional[str] = None
    organizer_name: str
    organizer_phone: str
    organizer_whatsapp: str
    organizer_email: EmailStr
    total_capacity: int
    status: str
    is_featured: bool
    terms_and_conditions: Optional[str] = None
    cancellation_policy: Optional[str] = None
    privacy_policy: Optional[str] = None
    entry_instructions: Optional[str] = None
    images: List[EventImageOut] = []
    announcements: List[EventAnnouncementOut] = []
    ticket_categories: List[TicketCategoryOut] = []
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
