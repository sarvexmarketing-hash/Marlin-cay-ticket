import hashlib
import hmac
from datetime import datetime, timezone
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.middleware.auth import require_permission
from app.models.auth import User
from app.models.operations import NotificationLog
from app.schemas.notification import NotificationLogOut, SendEmailRequest, SendWhatsAppRequest
from app.services.notification_service import (
    resend_notification,
    send_email_notification,
    send_whatsapp_notification,
)

router = APIRouter(prefix="/notifications", tags=["Notifications (WhatsApp & Email)"])


@router.get("", response_model=List[NotificationLogOut])
def list_notification_logs(
    booking_id: Optional[UUID] = Query(None),
    channel: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    limit: int = Query(100, ge=1, le=500),
    _: User = Depends(require_permission("notifications:read")),
    db: Session = Depends(get_db),
):
    stmt = select(NotificationLog).order_by(NotificationLog.created_at.desc()).limit(limit)
    if booking_id:
        stmt = stmt.where(NotificationLog.booking_id == booking_id)
    if channel:
        stmt = stmt.where(NotificationLog.channel == channel)
    if status_filter:
        stmt = stmt.where(NotificationLog.status == status_filter)
    return db.scalars(stmt).all()


@router.post("/whatsapp", response_model=NotificationLogOut)
def send_whatsapp_endpoint(
    payload: SendWhatsAppRequest,
    actor: User = Depends(require_permission("notifications:send")),
    db: Session = Depends(get_db),
):
    log = send_whatsapp_notification(
        db,
        booking_id=payload.booking_id,
        actor=actor,
        ticket_id=payload.ticket_id,
        message_type=payload.message_type,
        recipient_phone=payload.recipient_phone,
        include_combined_pdf=payload.include_combined_pdf,
        custom_note=payload.custom_note,
    )
    db.commit()
    db.refresh(log)
    return log


@router.post("/email", response_model=NotificationLogOut)
def send_email_endpoint(
    payload: SendEmailRequest,
    actor: User = Depends(require_permission("notifications:send")),
    db: Session = Depends(get_db),
):
    log = send_email_notification(
        db,
        booking_id=payload.booking_id,
        actor=actor,
        ticket_id=payload.ticket_id,
        recipient_email=str(payload.recipient_email) if payload.recipient_email else None,
        subject=payload.subject,
        include_combined_pdf=payload.include_combined_pdf,
        custom_note=payload.custom_note,
    )
    db.commit()
    db.refresh(log)
    return log


@router.post("/{log_id}/resend", response_model=NotificationLogOut)
def resend_notification_endpoint(
    log_id: UUID,
    actor: User = Depends(require_permission("notifications:send")),
    db: Session = Depends(get_db),
):
    log = resend_notification(db, log_id, actor)
    db.commit()
    db.refresh(log)
    return log


@router.get("/webhooks/whatsapp")
def verify_whatsapp_webhook(
    hub_mode: Optional[str] = Query(None, alias="hub.mode"),
    hub_verify_token: Optional[str] = Query(None, alias="hub.verify_token"),
    hub_challenge: Optional[str] = Query(None, alias="hub.challenge"),
):
    settings = get_settings()
    if (
        hub_mode == "subscribe"
        and settings.WHATSAPP_WEBHOOK_VERIFY_TOKEN
        and hub_verify_token == settings.WHATSAPP_WEBHOOK_VERIFY_TOKEN
    ):
        return Response(content=hub_challenge or "", media_type="text/plain")
    raise HTTPException(status_code=403, detail="Webhook verification failed")


@router.post("/webhooks/whatsapp")
async def whatsapp_delivery_webhook(request: Request, db: Session = Depends(get_db)):
    settings = get_settings()
    raw_body = await request.body()

    if settings.WHATSAPP_APP_SECRET:
        sig_header = request.headers.get("x-hub-signature-256", "")
        expected = "sha256=" + hmac.new(
            settings.WHATSAPP_APP_SECRET.encode("utf-8"),
            raw_body,
            hashlib.sha256,
        ).hexdigest()
        if not sig_header or not hmac.compare_digest(sig_header, expected):
            raise HTTPException(status_code=403, detail="Invalid webhook signature")
    elif settings.APP_ENV == "production":
        raise HTTPException(status_code=403, detail="WHATSAPP_APP_SECRET not configured")

    import json
    body = json.loads(raw_body.decode("utf-8"))
    for entry in body.get("entry", []):
        for change in entry.get("changes", []):
            value = change.get("value", {})
            for st in value.get("statuses", []):
                msg_id = st.get("id")
                status_val = st.get("status")
                if not msg_id:
                    continue
                log = db.scalar(
                    select(NotificationLog).where(NotificationLog.provider_message_id == msg_id)
                )
                if not log:
                    continue
                if status_val in ("delivered", "read"):
                    log.status = "delivered"
                    log.delivered_at = datetime.now(timezone.utc)
                elif status_val == "failed":
                    log.status = "failed"
                    errors = st.get("errors") or []
                    if errors:
                        log.error_message = str(errors[0].get("title") or errors[0])
    db.commit()
    return {"received": True}
