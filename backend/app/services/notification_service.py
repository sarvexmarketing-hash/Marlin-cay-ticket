import base64
import smtplib
from datetime import datetime, timezone
from email.message import EmailMessage
from typing import Optional

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import NotFoundError
from app.models.auth import User
from app.models.event import Event
from app.models.operations import NotificationLog
from app.models.ticket import Booking, Ticket
from app.services.audit_service import record_audit_log
from app.services.pdf_service import build_booking_combined_pdf, build_single_ticket_pdf


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _normalize_phone_e164(phone: str) -> str:
    cleaned = "".join(ch for ch in phone if ch.isdigit() or ch == "+")
    if cleaned.startswith("+"):
        return cleaned[1:]
    return cleaned


def send_whatsapp_notification(
    db: Session,
    *,
    booking_id,
    actor: User,
    ticket_id=None,
    message_type: str = "ticket_delivery",
    recipient_phone: Optional[str] = None,
    include_combined_pdf: bool = True,
    custom_note: Optional[str] = None,
) -> NotificationLog:
    settings = get_settings()
    booking = db.get(Booking, booking_id)
    if not booking or booking.deleted_at is not None:
        raise NotFoundError("Booking not found")
    event = db.get(Event, booking.event_id)
    if not event:
        raise NotFoundError("Event not found")

    ticket: Optional[Ticket] = None
    if ticket_id:
        ticket = db.get(Ticket, ticket_id)
        if not ticket or ticket.booking_id != booking.id:
            raise NotFoundError("Ticket not found in this booking")

    target_phone = recipient_phone or booking.customer_phone
    wa_number = _normalize_phone_e164(target_phone)

    template_map = {
        "booking_confirmation": "event_booking_confirmation",
        "ticket_delivery": "event_ticket_delivery",
        "payment_confirmation": "event_payment_confirmation",
        "event_reminder": "event_reminder",
    }
    template_name = template_map.get(message_type, "event_ticket_delivery")

    summary_text = (
        f"Hello {booking.customer_name},\n"
        f"Booking Ref: {booking.booking_reference}\n"
        f"Event: {event.name}\n"
        f"Date: {event.event_date.strftime('%d %b %Y')} at {event.start_time.strftime('%I:%M %p')}\n"
        f"Venue: {event.venue_name}, {event.city}\n"
        f"Payment Status: {booking.payment_status.replace('_', ' ').title()}\n"
        f"Tickets Issued: {len(booking.tickets)}"
    )
    if custom_note:
        summary_text += f"\nNote: {custom_note}"

    log = NotificationLog(
        booking_id=booking.id,
        ticket_id=ticket.id if ticket else None,
        channel="whatsapp",
        recipient=target_phone,
        template_name=template_name,
        payload={
            "message_type": message_type,
            "summary": summary_text,
            "booking_reference": booking.booking_reference,
            "include_combined_pdf": include_combined_pdf,
        },
        status="pending",
        sent_by_id=actor.id,
    )
    db.add(log)
    db.flush()

    if not settings.WHATSAPP_PHONE_NUMBER_ID or not settings.WHATSAPP_ACCESS_TOKEN:
        log.status = "failed"
        log.error_message = (
            "WhatsApp Business Cloud API credentials are not configured "
            "(missing WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_ACCESS_TOKEN)."
        )
        db.flush()
        return log

    base_url = f"https://graph.facebook.com/{settings.WHATSAPP_API_VERSION}/{settings.WHATSAPP_PHONE_NUMBER_ID}"
    headers = {"Authorization": f"Bearer {settings.WHATSAPP_ACCESS_TOKEN}"}

    try:
        with httpx.Client(timeout=20.0) as client:
            if ticket or (include_combined_pdf and booking.tickets):
                if ticket:
                    pdf_bytes = build_single_ticket_pdf(ticket, event, ticket.category, booking)
                    filename = f"{ticket.ticket_code}.pdf"
                else:
                    pdf_bytes = build_booking_combined_pdf(booking, event)
                    filename = f"{booking.booking_reference}_tickets.pdf"

                media_resp = client.post(
                    f"{base_url}/media",
                    headers=headers,
                    data={"messaging_product": "whatsapp"},
                    files={"file": (filename, pdf_bytes, "application/pdf")},
                )
                media_resp.raise_for_status()
                media_id = media_resp.json().get("id")

                msg_payload = {
                    "messaging_product": "whatsapp",
                    "to": wa_number,
                    "type": "document",
                    "document": {
                        "id": media_id,
                        "filename": filename,
                        "caption": summary_text,
                    },
                }
            else:
                msg_payload = {
                    "messaging_product": "whatsapp",
                    "to": wa_number,
                    "type": "text",
                    "text": {"preview_url": False, "body": summary_text},
                }

            msg_resp = client.post(
                f"{base_url}/messages",
                headers={**headers, "Content-Type": "application/json"},
                json=msg_payload,
            )
            msg_resp.raise_for_status()
            data = msg_resp.json()
            messages = data.get("messages") or []
            log.provider_message_id = messages[0].get("id") if messages else None
            log.status = "sent"
            log.sent_at = _utcnow()
    except Exception as exc:
        log.status = "failed"
        log.error_message = str(exc)[:1000]

    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="notification.whatsapp",
        entity_type="notification_log",
        entity_id=str(log.id),
        new_values={"status": log.status, "recipient": log.recipient, "booking_id": str(booking.id)},
    )
    db.flush()
    return log


def send_email_notification(
    db: Session,
    *,
    booking_id,
    actor: User,
    ticket_id=None,
    recipient_email: Optional[str] = None,
    subject: Optional[str] = None,
    include_combined_pdf: bool = True,
    custom_note: Optional[str] = None,
) -> NotificationLog:
    settings = get_settings()
    booking = db.get(Booking, booking_id)
    if not booking or booking.deleted_at is not None:
        raise NotFoundError("Booking not found")
    event = db.get(Event, booking.event_id)
    if not event:
        raise NotFoundError("Event not found")

    ticket: Optional[Ticket] = None
    if ticket_id:
        ticket = db.get(Ticket, ticket_id)
        if not ticket or ticket.booking_id != booking.id:
            raise NotFoundError("Ticket not found in this booking")

    target_email = recipient_email or booking.customer_email
    if not target_email:
        log = NotificationLog(
            booking_id=booking.id,
            ticket_id=ticket.id if ticket else None,
            channel="email",
            recipient="",
            subject=subject or f"Your Tickets for {event.name} ({booking.booking_reference})",
            status="failed",
            error_message="No recipient email address on booking or request",
            sent_by_id=actor.id,
        )
        db.add(log)
        db.flush()
        return log

    mail_subject = subject or f"Your Official Passes for {event.name} — Ref {booking.booking_reference}"
    entry_instructions = event.entry_instructions or "Present your QR pass at the venue gate."
    start_time_str = event.start_time.strftime("%I:%M %p").lstrip("0")
    body_text = (
        f"Dear {booking.customer_name},\n\n"
        f"Thank you for confirming your reservation with {event.organizer_name}.\n\n"
        f"Booking Reference: {booking.booking_reference}\n"
        f"Event: {event.name}\n"
        f"Date: {event.event_date.strftime('%A, %d %B %Y')}\n"
        f"Time: {start_time_str} onwards\n"
        f"Venue: {event.venue_name}, {event.venue_address}, {event.city}\n\n"
        f"Entry Instructions:\n{entry_instructions}\n\n"
        + (f"Concierge Note:\n{custom_note}\n\n" if custom_note else "")
        + f"For assistance, contact {event.organizer_phone} or {event.organizer_email}.\n"
    )

    attachment_bytes: Optional[bytes] = None
    attachment_name: Optional[str] = None
    if ticket:
        attachment_bytes = build_single_ticket_pdf(ticket, event, ticket.category, booking)
        attachment_name = f"{ticket.ticket_code}.pdf"
    elif include_combined_pdf and booking.tickets:
        attachment_bytes = build_booking_combined_pdf(booking, event)
        attachment_name = f"{booking.booking_reference}_tickets.pdf"

    log = NotificationLog(
        booking_id=booking.id,
        ticket_id=ticket.id if ticket else None,
        channel="email",
        recipient=target_email,
        subject=mail_subject,
        payload={
            "booking_reference": booking.booking_reference,
            "attachment": attachment_name,
            "provider": settings.EMAIL_PROVIDER,
        },
        status="pending",
        sent_by_id=actor.id,
    )
    db.add(log)
    db.flush()

    try:
        if settings.EMAIL_PROVIDER == "resend":
            if not settings.RESEND_API_KEY:
                raise RuntimeError("RESEND_API_KEY is not configured")
            resend_payload: dict = {
                "from": f"{settings.EMAIL_FROM_NAME} <{settings.EMAIL_FROM_ADDRESS}>",
                "to": [target_email],
                "subject": mail_subject,
                "text": body_text,
            }
            if attachment_bytes and attachment_name:
                resend_payload["attachments"] = [
                    {
                        "filename": attachment_name,
                        "content": base64.b64encode(attachment_bytes).decode("ascii"),
                    }
                ]
            with httpx.Client(timeout=20.0) as client:
                resp = client.post(
                    "https://api.resend.com/emails",
                    headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}"},
                    json=resend_payload,
                )
                resp.raise_for_status()
                log.provider_message_id = resp.json().get("id")
                log.status = "sent"
                log.sent_at = _utcnow()
        else:
            if not settings.SMTP_HOST:
                raise RuntimeError("SMTP_HOST is not configured")
            sender_addr = (
                settings.SMTP_USERNAME
                if settings.EMAIL_FROM_ADDRESS.endswith(".example.com") and settings.SMTP_USERNAME
                else settings.EMAIL_FROM_ADDRESS
            )
            msg = EmailMessage()
            msg["Subject"] = mail_subject
            msg["From"] = f"{settings.EMAIL_FROM_NAME} <{sender_addr}>"
            msg["To"] = target_email
            msg.set_content(body_text)
            if attachment_bytes and attachment_name:
                msg.add_attachment(
                    attachment_bytes,
                    maintype="application",
                    subtype="pdf",
                    filename=attachment_name,
                )
            if settings.SMTP_PORT == 465:
                with smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20) as smtp:
                    if settings.SMTP_USERNAME and settings.SMTP_PASSWORD:
                        smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
                    smtp.send_message(msg)
            else:
                with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20) as smtp:
                    if settings.SMTP_USE_TLS:
                        smtp.starttls()
                    if settings.SMTP_USERNAME and settings.SMTP_PASSWORD:
                        smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
                    smtp.send_message(msg)
            log.status = "sent"
            log.sent_at = _utcnow()
    except Exception as exc:
        log.status = "failed"
        log.error_message = str(exc)[:1000]

    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="notification.email",
        entity_type="notification_log",
        entity_id=str(log.id),
        new_values={"status": log.status, "recipient": log.recipient, "booking_id": str(booking.id)},
    )
    db.flush()
    return log


def resend_notification(db: Session, log_id, actor: User) -> NotificationLog:
    existing = db.scalar(select(NotificationLog).where(NotificationLog.id == log_id))
    if not existing:
        raise NotFoundError("Notification log not found")
    if existing.channel == "whatsapp":
        return send_whatsapp_notification(
            db,
            booking_id=existing.booking_id,
            actor=actor,
            ticket_id=existing.ticket_id,
            message_type=str(existing.payload.get("message_type", "ticket_delivery")),
            recipient_phone=existing.recipient,
            include_combined_pdf=bool(existing.payload.get("include_combined_pdf", True)),
        )
    return send_email_notification(
        db,
        booking_id=existing.booking_id,
        actor=actor,
        ticket_id=existing.ticket_id,
        recipient_email=existing.recipient,
        subject=existing.subject,
        include_combined_pdf=True,
    )
