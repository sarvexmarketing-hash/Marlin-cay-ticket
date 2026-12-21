import base64
import html
import logging
import smtplib
import time
from datetime import datetime, timezone
from email.message import EmailMessage
from typing import Dict, Optional

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

logger = logging.getLogger("marlin_cay.notifications")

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


def _build_email_content(
    *,
    booking: Booking,
    event: Event,
    ticket: Optional[Ticket],
    email_type: str,
    subject: Optional[str],
    custom_note: Optional[str],
) -> Dict[str, str]:
    start_time_str = event.start_time.strftime("%I:%M %p").lstrip("0")
    date_str = event.event_date.strftime("%A, %d %B %Y")
    entry_instructions = event.entry_instructions or "Present your QR pass at the venue gate."

    pass_lines = []
    if ticket:
        cat_name = ticket.category.name if ticket.category else "Pass"
        pass_lines.append(f"{ticket.ticket_code} — {cat_name}")
    else:
        for t in booking.tickets:
            cat_name = t.category.name if t.category else "Pass"
            pass_lines.append(f"{t.ticket_code} — {cat_name}")

    passes_text = "\n".join(f"  • {line}" for line in pass_lines) if pass_lines else "  • Passes pending issuance"
    passes_html = (
        "".join(f"<li style='margin:4px 0;font-family:monospace;'>{html.escape(line)}</li>" for line in pass_lines)
        if pass_lines
        else "<li>Passes pending issuance</li>"
    )

    if email_type == "booking_confirmation":
        default_subject = f"Booking Confirmed: {event.name} — Ref {booking.booking_reference}"
        heading = "Reservation Confirmed"
        intro = f"Your reservation for {event.name} is confirmed. Your official PDF QR pass(es) are attached."
    elif email_type == "ticket_resend":
        default_subject = f"Resent Passes: {event.name} — Ref {booking.booking_reference}"
        heading = "Official Passes (Resent)"
        intro = f"As requested, your official QR pass(es) for {event.name} are attached to this email."
    elif email_type == "cancellation":
        default_subject = f"Booking Cancelled: {event.name} — Ref {booking.booking_reference}"
        heading = "Booking Cancelled"
        reason = booking.cancellation_reason or "Cancelled by organizer desk."
        intro = (
            f"Your booking ({booking.booking_reference}) for {event.name} has been cancelled. "
            f"Reason: {reason}. Any previously issued QR passes for this booking are now invalid."
        )
    elif email_type == "admin_manual":
        default_subject = f"Important Update: {event.name} — Ref {booking.booking_reference}"
        heading = "Organizer Message"
        intro = f"Message regarding your reservation ({booking.booking_reference}) for {event.name}."
    else:
        default_subject = f"Your Official Passes for {event.name} — Ref {booking.booking_reference}"
        heading = "Your Official Event Passes"
        intro = f"Thank you for booking with {event.organizer_name}. Your individual QR admission pass(es) are attached."

    mail_subject = subject or default_subject
    support_contact = (
        f"{event.organizer_phone}"
        + (f" | {event.organizer_email}" if event.organizer_email and not event.organizer_email.endswith(".example.com") else "")
    )

    body_text = (
        f"Dear {booking.customer_name},\n\n"
        f"{intro}\n\n"
        f"Booking Reference: {booking.booking_reference}\n"
        f"Event: {event.name}\n"
        f"Date: {date_str}\n"
        f"Time: {start_time_str} onwards\n"
        f"Venue: {event.venue_name}, {event.venue_address}, {event.city}\n"
        f"Payment Status: {booking.payment_status.replace('_', ' ').title()}\n\n"
        f"Pass Codes:\n{passes_text}\n\n"
        + (f"Entry Instructions:\n{entry_instructions}\n\n" if email_type != "cancellation" else "")
        + (f"Concierge Note:\n{custom_note}\n\n" if custom_note else "")
        + f"For assistance, contact {support_contact}.\n"
    )

    note_block = (
        f"<div style='margin:16px 0;padding:12px 16px;border-left:3px solid #D4AF37;background:#141821;color:#E5E7EB;'>"
        f"<strong>Concierge Note:</strong><br/>{html.escape(custom_note)}</div>"
        if custom_note
        else ""
    )
    entry_block = (
        f"<p style='margin:14px 0 0;color:#CBD5E1;font-size:13px;'><strong>Entry Instructions:</strong> {html.escape(entry_instructions)}</p>"
        if email_type != "cancellation"
        else ""
    )
    body_html = f"""
    <div style="background:#050608;color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:28px 16px;">
      <div style="max-width:600px;margin:0 auto;border:1px solid #262B36;border-radius:16px;background:#0B0E14;padding:28px;">
        <p style="margin:0;color:#D4AF37;font-size:11px;letter-spacing:0.22em;text-transform:uppercase;font-weight:700;">
          {html.escape(event.organizer_name)}
        </p>
        <h1 style="margin:8px 0 12px;font-size:22px;color:#FFFFFF;">{html.escape(heading)}</h1>
        <p style="margin:0 0 18px;color:#CBD5E1;font-size:14px;line-height:1.6;">
          Dear {html.escape(booking.customer_name)},<br/><br/>{html.escape(intro)}
        </p>
        <div style="background:#111622;border:1px solid #232A38;border-radius:12px;padding:16px;font-size:13px;color:#E2E8F0;">
          <p style="margin:4px 0;"><strong>Booking Reference:</strong> <span style="font-family:monospace;color:#D4AF37;">{html.escape(booking.booking_reference)}</span></p>
          <p style="margin:4px 0;"><strong>Event:</strong> {html.escape(event.name)}</p>
          <p style="margin:4px 0;"><strong>Date &amp; Time:</strong> {html.escape(date_str)} • {html.escape(start_time_str)} onwards</p>
          <p style="margin:4px 0;"><strong>Venue:</strong> {html.escape(event.venue_name)}, {html.escape(event.venue_address)}, {html.escape(event.city)}</p>
          <p style="margin:4px 0;"><strong>Payment Status:</strong> {html.escape(booking.payment_status.replace('_', ' ').title())}</p>
        </div>
        <div style="margin:16px 0;">
          <p style="margin:0 0 6px;font-size:12px;text-transform:uppercase;letter-spacing:0.12em;color:#94A3B8;">Pass Codes</p>
          <ul style="margin:0;padding-left:18px;color:#F1F5F9;font-size:13px;">{passes_html}</ul>
        </div>
        {entry_block}
        {note_block}
        <hr style="border:none;border-top:1px solid #1E2430;margin:22px 0;"/>
        <p style="margin:0;color:#94A3B8;font-size:12px;">
          Need help? Contact {html.escape(support_contact)}
        </p>
      </div>
    </div>
    """.strip()

    return {"subject": mail_subject, "text": body_text, "html": body_html}


def _send_via_resend(
    *,
    api_key: str,
    from_header: str,
    to_email: str,
    reply_to: Optional[str],
    subject: str,
    text_body: str,
    html_body: str,
    attachment_bytes: Optional[bytes],
    attachment_name: Optional[str],
    idempotency_key: str,
    email_type: str,
    booking_reference: str,
) -> Optional[str]:
    resend_payload: dict = {
        "from": from_header,
        "to": [to_email],
        "subject": subject,
        "text": text_body,
        "html": html_body,
        "tags": [
            {"name": "email_type", "value": email_type},
            {"name": "booking_ref", "value": booking_reference},
        ],
    }
    if reply_to:
        resend_payload["reply_to"] = reply_to
    if attachment_bytes and attachment_name:
        resend_payload["attachments"] = [
            {
                "filename": attachment_name,
                "content": base64.b64encode(attachment_bytes).decode("ascii"),
            }
        ]

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Idempotency-Key": idempotency_key[:256],
    }

    max_attempts = 3
    for attempt in range(max_attempts):
        try:
            with httpx.Client(timeout=20.0) as client:
                resp = client.post(
                    "https://api.resend.com/emails",
                    headers=headers,
                    json=resend_payload,
                )
            status_code = resp.status_code if isinstance(getattr(resp, "status_code", None), int) else None
            if status_code is not None and (status_code == 429 or status_code >= 500) and attempt < max_attempts - 1:
                retry_after_raw = resp.headers.get("retry-after") if getattr(resp, "headers", None) else None
                try:
                    delay = min(5.0, max(0.3, float(retry_after_raw))) if retry_after_raw else 0.5 * (attempt + 1)
                except ValueError:
                    delay = 0.5 * (attempt + 1)
                time.sleep(delay)
                continue

            if status_code is not None and status_code >= 400:
                err_msg = f"Resend API error ({status_code})"
                try:
                    err_json = resp.json()
                    if isinstance(err_json, dict) and err_json.get("message"):
                        err_msg = f"Resend {err_json.get('name', status_code)}: {err_json['message']}"
                except Exception:
                    pass
                raise RuntimeError(err_msg)

            resp.raise_for_status()
            data = resp.json()
            return data.get("id") if isinstance(data, dict) else None
        except httpx.RequestError as exc:
            if attempt < max_attempts - 1:
                time.sleep(0.5 * (attempt + 1))
                continue
            raise RuntimeError(f"Resend network error: {exc}") from exc

    raise RuntimeError("Resend delivery failed after retries")


def _send_via_smtp(
    *,
    settings,
    to_email: str,
    subject: str,
    text_body: str,
    html_body: str,
    attachment_bytes: Optional[bytes],
    attachment_name: Optional[str],
) -> None:
    if not settings.SMTP_HOST:
        raise RuntimeError("SMTP_HOST is not configured")
    sender_addr = (
        settings.SMTP_USERNAME
        if settings.EMAIL_FROM_ADDRESS.endswith(".example.com") and settings.SMTP_USERNAME
        else settings.EMAIL_FROM_ADDRESS
    )
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"{settings.EMAIL_FROM_NAME} <{sender_addr}>"
    msg["To"] = to_email
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")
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


def send_email_notification(
    db: Session,
    *,
    booking_id,
    actor: User,
    ticket_id=None,
    email_type: str = "ticket_delivery",
    recipient_email: Optional[str] = None,
    subject: Optional[str] = None,
    include_combined_pdf: bool = True,
    custom_note: Optional[str] = None,
    idempotency_key: Optional[str] = None,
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
    content = _build_email_content(
        booking=booking,
        event=event,
        ticket=ticket,
        email_type=email_type,
        subject=subject,
        custom_note=custom_note,
    )
    mail_subject = content["subject"]

    if not target_email:
        log = NotificationLog(
            booking_id=booking.id,
            ticket_id=ticket.id if ticket else None,
            channel="email",
            recipient="",
            template_name=email_type,
            subject=mail_subject,
            payload={"email_type": email_type, "booking_reference": booking.booking_reference},
            status="failed",
            error_message="No recipient email address on booking or request",
            sent_by_id=actor.id,
        )
        db.add(log)
        db.flush()
        return log

    should_attach_pdf = email_type != "cancellation" and (
        ticket is not None or (include_combined_pdf and bool(booking.tickets))
    )
    attachment_bytes: Optional[bytes] = None
    attachment_name: Optional[str] = None
    if should_attach_pdf:
        if ticket:
            attachment_bytes = build_single_ticket_pdf(ticket, event, ticket.category, booking)
            attachment_name = f"{ticket.ticket_code}.pdf"
        elif booking.tickets:
            attachment_bytes = build_booking_combined_pdf(booking, event)
            attachment_name = f"{booking.booking_reference}_tickets.pdf"

    log = NotificationLog(
        booking_id=booking.id,
        ticket_id=ticket.id if ticket else None,
        channel="email",
        recipient=target_email,
        template_name=email_type,
        subject=mail_subject,
        payload={
            "booking_reference": booking.booking_reference,
            "email_type": email_type,
            "attachment": attachment_name,
            "include_combined_pdf": include_combined_pdf,
            "custom_note": custom_note,
            "provider": settings.EMAIL_PROVIDER,
        },
        status="pending",
        sent_by_id=actor.id,
    )
    db.add(log)
    db.flush()

    effective_idem_key = (idempotency_key or f"{email_type}/{booking.id}/{log.id}")[:256]
    from_header = f"{settings.EMAIL_FROM_NAME} <{settings.EMAIL_FROM_ADDRESS}>"
    reply_to = (
        event.organizer_email
        if event.organizer_email and not event.organizer_email.endswith(".example.com")
        else settings.EMAIL_FROM_ADDRESS
    )

    try:
        if settings.EMAIL_PROVIDER == "resend":
            try:
                if not settings.RESEND_API_KEY:
                    raise RuntimeError("RESEND_API_KEY is not configured")
                try:
                    provider_id = _send_via_resend(
                        api_key=settings.RESEND_API_KEY,
                        from_header=from_header,
                        to_email=target_email,
                        reply_to=reply_to,
                        subject=mail_subject,
                        text_body=content["text"],
                        html_body=content["html"],
                        attachment_bytes=attachment_bytes,
                        attachment_name=attachment_name,
                        idempotency_key=effective_idem_key,
                        email_type=email_type,
                        booking_reference=booking.booking_reference,
                    )
                except RuntimeError as first_err:
                    # Fallback if an older env still sets unverified mail.marlincay.online when marlincay.online is verified
                    if (
                        "mail.marlincay.online" in from_header
                        and "domain is not verified" in str(first_err).lower()
                    ):
                        fallback_from = from_header.replace("@mail.marlincay.online", "@marlincay.online")
                        provider_id = _send_via_resend(
                            api_key=settings.RESEND_API_KEY,
                            from_header=fallback_from,
                            to_email=target_email,
                            reply_to=reply_to,
                            subject=mail_subject,
                            text_body=content["text"],
                            html_body=content["html"],
                            attachment_bytes=attachment_bytes,
                            attachment_name=attachment_name,
                            idempotency_key=f"{effective_idem_key}-root",
                            email_type=email_type,
                            booking_reference=booking.booking_reference,
                        )
                    else:
                        raise
                log.provider_message_id = provider_id
                log.status = "sent"
                log.sent_at = _utcnow()
            except Exception as resend_exc:
                if settings.SMTP_FALLBACK_ENABLED and settings.SMTP_HOST:
                    logger.warning(
                        "Resend failed (%s); attempting SMTP fallback for %s",
                        resend_exc,
                        booking.booking_reference,
                    )
                    _send_via_smtp(
                        settings=settings,
                        to_email=target_email,
                        subject=mail_subject,
                        text_body=content["text"],
                        html_body=content["html"],
                        attachment_bytes=attachment_bytes,
                        attachment_name=attachment_name,
                    )
                    log.payload = {
                        **(log.payload or {}),
                        "provider": "smtp_fallback",
                        "resend_error": str(resend_exc)[:300],
                    }
                    log.status = "sent"
                    log.sent_at = _utcnow()
                else:
                    raise resend_exc
        else:
            _send_via_smtp(
                settings=settings,
                to_email=target_email,
                subject=mail_subject,
                text_body=content["text"],
                html_body=content["html"],
                attachment_bytes=attachment_bytes,
                attachment_name=attachment_name,
            )
            log.status = "sent"
            log.sent_at = _utcnow()
    except Exception as exc:
        log.status = "failed"
        log.error_message = str(exc)[:1000]
        logger.error("Email delivery failed for booking %s: %s", booking.booking_reference, log.error_message)

    record_audit_log(
        db,
        actor_user_id=actor.id,
        action="notification.email",
        entity_type="notification_log",
        entity_id=str(log.id),
        new_values={
            "status": log.status,
            "email_type": email_type,
            "provider": (log.payload or {}).get("provider", settings.EMAIL_PROVIDER),
            "recipient": log.recipient,
            "booking_id": str(booking.id),
        },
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
    prev_type = str((existing.payload or {}).get("email_type") or existing.template_name or "ticket_resend")
    if prev_type == "ticket_delivery":
        prev_type = "ticket_resend"
    return send_email_notification(
        db,
        booking_id=existing.booking_id,
        actor=actor,
        ticket_id=existing.ticket_id,
        email_type=prev_type,
        recipient_email=existing.recipient,
        subject=existing.subject,
        include_combined_pdf=bool((existing.payload or {}).get("include_combined_pdf", True)),
        custom_note=(existing.payload or {}).get("custom_note"),
    )
