from datetime import datetime
from decimal import Decimal
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class ScannerCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    device_identifier: str = Field(..., min_length=2, max_length=120)
    event_id: Optional[UUID] = None
    assigned_user_id: Optional[UUID] = None
    gate_name: Optional[str] = Field(None, max_length=100)
    is_active: bool = True


class ScannerUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=120)
    event_id: Optional[UUID] = None
    assigned_user_id: Optional[UUID] = None
    gate_name: Optional[str] = Field(None, max_length=100)
    is_active: Optional[bool] = None


class ScannerOut(BaseModel):
    id: UUID
    name: str
    device_identifier: str
    event_id: Optional[UUID] = None
    assigned_user_id: Optional[UUID] = None
    gate_name: Optional[str] = None
    is_active: bool
    last_active_at: Optional[datetime] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ScanRequest(BaseModel):
    qr_token: str = Field(..., min_length=5, max_length=512)
    event_id: UUID
    scanner_id: Optional[UUID] = None
    gate_name: Optional[str] = Field(None, max_length=100)


class ScanBookedItemSummary(BaseModel):
    category_name: str
    quantity: int


class ScanSiblingTicketSummary(BaseModel):
    ticket_code: str
    category_name: str
    attendee_name: Optional[str] = None
    status: str
    checked_in_at: Optional[datetime] = None


class ScanResponse(BaseModel):
    status: str  # VALID_TICKET | ALREADY_SCANNED | INVALID_TICKET
    result: str  # valid | already_used | invalid | cancelled | refunded | wrong_event
    message: str
    ticket_id: Optional[UUID] = None
    ticket_code: Optional[str] = None
    booking_reference: Optional[str] = None
    attendee_name: Optional[str] = None
    ticket_category: Optional[str] = None
    entry_timestamp: Optional[datetime] = None
    previous_checkin_timestamp: Optional[datetime] = None
    previous_operator_name: Optional[str] = None
    # Enriched booking summary for authorized gate staff & admins
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    payment_status: Optional[str] = None
    is_complimentary: Optional[bool] = None
    final_amount: Optional[Decimal] = None
    paid_amount: Optional[Decimal] = None
    booking_total_tickets: int = 0
    booking_checked_in_count: int = 0
    booking_items: List[ScanBookedItemSummary] = []
    booking_tickets: List[ScanSiblingTicketSummary] = []


class CheckInLogOut(BaseModel):
    id: UUID
    ticket_id: Optional[UUID] = None
    ticket_code: Optional[str] = None
    booking_reference: Optional[str] = None
    attendee_name: Optional[str] = None
    category_name: Optional[str] = None
    event_id: Optional[UUID] = None
    scanner_id: Optional[UUID] = None
    scanner_name: Optional[str] = None
    scanned_by_id: UUID
    scanned_by_name: str
    result: str
    gate_name: Optional[str] = None
    notes: Optional[str] = None
    scanned_at: datetime

    model_config = {"from_attributes": True}


class CategoryEntryStat(BaseModel):
    category_id: UUID
    category_name: str
    issued: int
    checked_in: int
    remaining: int
    entry_percentage: float


class ScannerEntryStat(BaseModel):
    operator_id: UUID
    operator_name: str
    gate_name: Optional[str] = None
    valid_scans: int
    duplicate_attempts: int
    invalid_attempts: int


class LiveEntryStatsOut(BaseModel):
    event_id: UUID
    event_name: str
    total_tickets_issued: int
    total_checked_in: int
    total_remaining: int
    entry_percentage: float
    category_stats: List[CategoryEntryStat]
    scanner_stats: List[ScannerEntryStat]
    latest_check_ins: List[CheckInLogOut]
