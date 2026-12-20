from datetime import datetime
from typing import Any, Dict, Optional
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field


class SendWhatsAppRequest(BaseModel):
    booking_id: UUID
    ticket_id: Optional[UUID] = None
    message_type: str = Field(
        "ticket_delivery",
        pattern="^(booking_confirmation|ticket_delivery|payment_confirmation|event_reminder)$",
    )
    recipient_phone: Optional[str] = None
    include_combined_pdf: bool = True
    custom_note: Optional[str] = None


class SendEmailRequest(BaseModel):
    booking_id: UUID
    ticket_id: Optional[UUID] = None
    email_type: str = Field(
        "ticket_delivery",
        pattern="^(booking_confirmation|ticket_delivery|ticket_resend|cancellation|admin_manual)$",
    )
    recipient_email: Optional[EmailStr] = None
    subject: Optional[str] = Field(None, max_length=255)
    include_combined_pdf: bool = True
    custom_note: Optional[str] = None
    idempotency_key: Optional[str] = Field(None, max_length=256)


class NotificationLogOut(BaseModel):
    id: UUID
    booking_id: UUID
    ticket_id: Optional[UUID] = None
    channel: str
    recipient: str
    template_name: Optional[str] = None
    subject: Optional[str] = None
    payload: Dict[str, Any] = {}
    status: str
    provider_message_id: Optional[str] = None
    error_message: Optional[str] = None
    sent_at: Optional[datetime] = None
    delivered_at: Optional[datetime] = None
    created_at: datetime

    model_config = {"from_attributes": True}
