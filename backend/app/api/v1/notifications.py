import base64
import hashlib
import hmac
import json
import time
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
        email_type=payload.email_type,
        recipient_email=str(payload.recipient_email) if payload.recipient_email else None,
        subject=payload.subject,
        include_combined_pdf=payload.include_combined_pdf,
        custom_note=payload.custom_note,
        idempotency_key=payload.idempotency_key,
    )
    db.commit()
    db.refresh(log)
    return log


def _verify_svix_signature(raw_body: bytes, headers, secret: str) -> None:
    svix_id = headers.get("svix-id", "")
    svix_ts = headers.get("svix-timestamp", "")
    svix_sig = headers.get("svix-signature", "")
    if not svix_id or not svix_ts or not svix_sig:
        raise HTTPException(status_code=400, detail="Missing webhook signature headers")

    try:
        ts_int = int(svix_ts)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid svix-timestamp header")
    if abs(int(time.time()) - ts_int) > 300:
        raise HTTPException(status_code=403, detail="Expired webhook timestamp")

    raw_secret = secret.split("whsec_", 1)[1] if secret.startswith("whsec_") else secret
    secret_bytes = base64.b64decode(raw_secret)
    signed_content = f"{svix_id}.{svix_ts}.{raw_body.decode('utf-8')}".encode("utf-8")
    expected_b64 = base64.b64encode(
        hmac.new(secret_bytes, signed_content, hashlib.sha256).digest()
    ).decode("ascii")

    for part in svix_sig.split(" "):
        if part.startswith("v1,") and hmac.compare_digest(part[3:], expected_b64):
            return
    raise HTTPException(status_code=403, detail="Invalid Resend webhook signature")


@router.post("/webhooks/resend")
async def resend_delivery_webhook(request: Request, db: Session = Depends(get_db)):
    settings = get_settings()
    raw_body = await request.body()

    if settings.RESEND_WEBHOOK_SECRET:
        _verify_svix_signature(raw_body, request.headers, settings.RESEND_WEBHOOK_SECRET)
    elif settings.APP_ENV == "production":
        raise HTTPException(status_code=403, detail="RESEND_WEBHOOK_SECRET not configured")

    body = json.loads(raw_body.decode("utf-8"))
    event_type = body.get("type", "")
    data = body.get("data") or {}
    email_id = data.get("email_id")

    if email_id:
        log = db.scalar(
            select(NotificationLog).where(NotificationLog.provider_message_id == email_id)
        )
        if log:
            if event_type == "email.delivered":
                log.status = "delivered"
                log.delivered_at = datetime.now(timezone.utc)
            elif event_type == "email.sent":
                if log.status == "pending":
                    log.status = "sent"
                    log.sent_at = datetime.now(timezone.utc)
            elif event_type in ("email.bounced", "email.complained", "email.failed"):
                log.status = "failed"
                bounce = data.get("bounce") or {}
                reason = bounce.get("message") or data.get("reason") or event_type
                log.error_message = str(reason)[:1000]
            elif event_type == "email.delivery_delayed":
                log.payload = {**(log.payload or {}), "delivery_delayed": True}
            db.commit()

    return {"received": True}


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
