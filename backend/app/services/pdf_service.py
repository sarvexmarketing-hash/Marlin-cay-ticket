import io
import zipfile
from pathlib import Path
from typing import List

import qrcode
from PIL import Image
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

from app.core.security import decrypt_qr_token
from app.models.event import Event
from app.models.ticket import Booking, Ticket, TicketCategory


def generate_qr_png_bytes(raw_token: str, box_size: int = 10) -> bytes:
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_H,
        box_size=box_size,
        border=4,
    )
    qr.add_data(raw_token)
    qr.make(fit=True)
    img: Image.Image = qr.make_image(fill_color="black", back_color="white").convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _wrap_text(c: canvas.Canvas, text: str, max_width: float, font_name: str, font_size: int) -> List[str]:
    words = text.replace("\n", " \n ").split(" ")
    lines: List[str] = []
    current = ""
    for word in words:
        if word == "\n":
            lines.append(current.strip())
            current = ""
            continue
        candidate = f"{current} {word}".strip()
        if c.stringWidth(candidate, font_name, font_size) <= max_width:
            current = candidate
        else:
            if current:
                lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def _draw_ticket_page(
    c: canvas.Canvas,
    ticket: Ticket,
    event: Event,
    category: TicketCategory,
    booking: Booking,
) -> None:
    width, height = A4  # 595.27 x 841.89 pt

    # Outer dark charcoal backdrop
    c.setFillColor(colors.HexColor("#0B0D12"))
    c.rect(0, 0, width, height, fill=1, stroke=0)

    margin = 16 * mm
    card_w = width - 2 * margin
    card_h = height - 2 * margin

    # Main luxury card surface
    c.setFillColor(colors.HexColor("#131720"))
    c.setStrokeColor(colors.HexColor("#2A3242"))
    c.setLineWidth(1.2)
    c.roundRect(margin, margin, card_w, card_h, 12, fill=1, stroke=1)

    # Top header banner strip
    header_h = 46 * mm
    header_y = height - margin - header_h
    c.setFillColor(colors.HexColor("#1A202C"))
    c.roundRect(margin, header_y, card_w, header_h, 12, fill=1, stroke=0)
    # Square off bottom corners of header strip
    c.rect(margin, header_y, card_w, 14, fill=1, stroke=0)

    # Silver/Gold top accent bar
    c.setFillColor(colors.HexColor("#D4AF37"))
    c.rect(margin, height - margin - 4, card_w, 4, fill=1, stroke=0)

    # Brand & Pass Type + Optional Logo
    logo_path = Path(__file__).resolve().parent.parent / "assets" / "marlin-cay-logo.png"
    text_offset_x = margin + 22
    if logo_path.exists():
        c.drawImage(
            str(logo_path),
            margin + 20,
            height - margin - 42,
            width=28,
            height=28,
            mask="auto",
        )
        text_offset_x = margin + 56

    c.setFillColor(colors.HexColor("#E5E7EB"))
    c.setFont("Helvetica-Bold", 9.5)
    c.drawString(text_offset_x, height - margin - 26, "OFFICIAL ADMISSION PASS  •  MARLIN CAY")

    # Category pill badge on top right
    badge_text = category.name.upper()
    c.setFont("Helvetica-Bold", 10)
    badge_w = max(84, c.stringWidth(badge_text, "Helvetica-Bold", 10) + 28)
    badge_x = width - margin - 22 - badge_w
    badge_y = height - margin - 34
    c.setFillColor(colors.HexColor("#D4AF37"))
    c.roundRect(badge_x, badge_y, badge_w, 22, 6, fill=1, stroke=0)
    c.setFillColor(colors.HexColor("#0B0D12"))
    c.drawCentredString(badge_x + badge_w / 2, badge_y + 7, badge_text)

    # Event Title
    c.setFillColor(colors.HexColor("#FFFFFF"))
    c.setFont("Helvetica-Bold", 22)
    title_lines = _wrap_text(c, event.name, card_w - 44, "Helvetica-Bold", 22)
    ty = height - margin - 58
    for line in title_lines[:2]:
        c.drawString(margin + 22, ty, line)
        ty -= 26

    if event.subtitle:
        c.setFillColor(colors.HexColor("#9CA3AF"))
        c.setFont("Helvetica", 10.5)
        c.drawString(margin + 22, ty + 4, event.subtitle[:85])

    # Event Date / Time / Venue Grid
    info_y = header_y - 24
    col_w = (card_w - 44) / 2

    def draw_kv(x: float, y: float, label: str, val: str, sub: str = "") -> None:
        c.setFillColor(colors.HexColor("#9CA3AF"))
        c.setFont("Helvetica-Bold", 8)
        c.drawString(x, y, label.upper())
        c.setFillColor(colors.HexColor("#F9FAFB"))
        c.setFont("Helvetica-Bold", 12)
        c.drawString(x, y - 15, val[:42])
        if sub:
            c.setFillColor(colors.HexColor("#D1D5DB"))
            c.setFont("Helvetica", 9.5)
            c.drawString(x, y - 29, sub[:55])

    date_str = event.event_date.strftime("%A, %d %B %Y")
    time_str = f"{event.start_time.strftime('%I:%M %p')} – {event.end_time.strftime('%I:%M %p')}"
    draw_kv(margin + 22, info_y, "Date & Doors", date_str, time_str)
    draw_kv(margin + 22 + col_w, info_y, "Venue", event.venue_name, f"{event.city}")

    info_y2 = info_y - 54
    draw_kv(margin + 22, info_y2, "Attendee", ticket.attendee_name or booking.customer_name, ticket.attendee_phone or booking.customer_phone)
    draw_kv(
        margin + 22 + col_w,
        info_y2,
        "Booking Reference",
        booking.booking_reference,
        f"Issued: {ticket.issued_at.strftime('%d %b %Y, %I:%M %p UTC')}",
    )

    # Dashed perforation divider
    perf_y = info_y2 - 52
    c.setStrokeColor(colors.HexColor("#374151"))
    c.setDash(5, 4)
    c.line(margin + 14, perf_y, width - margin - 14, perf_y)
    c.setDash()

    # High-contrast white QR container (critical for fast reliable print & screen scanning)
    qr_box_size = 64 * mm
    qr_box_x = (width - qr_box_size) / 2
    qr_box_y = perf_y - qr_box_size - 24

    c.setFillColor(colors.white)
    c.roundRect(qr_box_x - 10, qr_box_y - 10, qr_box_size + 20, qr_box_size + 20, 10, fill=1, stroke=0)

    raw_token = decrypt_qr_token(ticket.qr_token_encrypted)
    qr_png = generate_qr_png_bytes(raw_token, box_size=12)
    qr_reader = ImageReader(io.BytesIO(qr_png))
    c.drawImage(qr_reader, qr_box_x, qr_box_y, width=qr_box_size, height=qr_box_size)

    # Ticket ID and Status beneath QR
    id_y = qr_box_y - 34
    c.setFillColor(colors.HexColor("#9CA3AF"))
    c.setFont("Helvetica-Bold", 8.5)
    c.drawCentredString(width / 2, id_y + 14, "UNIQUE TICKET ID")
    c.setFillColor(colors.HexColor("#FFFFFF"))
    c.setFont("Courier-Bold", 15)
    c.drawCentredString(width / 2, id_y - 2, ticket.ticket_code)

    status_color = "#10B981" if ticket.status == "active" else "#EF4444"
    c.setFillColor(colors.HexColor(status_color))
    c.setFont("Helvetica-Bold", 9.5)
    c.drawCentredString(width / 2, id_y - 18, f"STATUS: {ticket.status.upper()}  •  SINGLE-USE ENCRYPTED PASS")

    # Entry Instructions & Terms box
    terms_y = id_y - 44
    c.setFillColor(colors.HexColor("#1B212E"))
    c.roundRect(margin + 20, margin + 22, card_w - 40, terms_y - (margin + 22), 8, fill=1, stroke=0)

    c.setFillColor(colors.HexColor("#D4AF37"))
    c.setFont("Helvetica-Bold", 8.5)
    c.drawString(margin + 32, terms_y - 16, "ENTRY INSTRUCTIONS & TERMS")

    instructions = (
        event.entry_instructions
        or "Present this QR pass at the venue entrance. Each QR code admits one guest and becomes invalid once scanned."
    )
    terms = event.terms_and_conditions or "Valid government photo ID may be requested at the gate."
    combined_notes = f"{instructions} | {terms}"
    c.setFillColor(colors.HexColor("#D1D5DB"))
    c.setFont("Helvetica", 8)
    note_lines = _wrap_text(c, combined_notes, card_w - 64, "Helvetica", 8)
    ny = terms_y - 30
    for line in note_lines[:7]:
        c.drawString(margin + 32, ny, line)
        ny -= 11

    # Footer
    c.setFillColor(colors.HexColor("#6B7280"))
    c.setFont("Helvetica", 7.5)
    c.drawCentredString(
        width / 2,
        margin + 10,
        f"Organizer: {event.organizer_name}  •  Support: {event.organizer_phone}  •  {event.organizer_email}",
    )


def build_single_ticket_pdf(
    ticket: Ticket,
    event: Event,
    category: TicketCategory,
    booking: Booking,
) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    c.setTitle(f"Ticket {ticket.ticket_code} - {event.name}")
    _draw_ticket_page(c, ticket, event, category, booking)
    c.showPage()
    c.save()
    return buf.getvalue()


def build_booking_combined_pdf(booking: Booking, event: Event) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    c.setTitle(f"Booking {booking.booking_reference} - {event.name}")
    for ticket in booking.tickets:
        _draw_ticket_page(c, ticket, event, ticket.category, booking)
        c.showPage()
    c.save()
    return buf.getvalue()


def build_booking_tickets_zip(booking: Booking, event: Event) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        combined_pdf = build_booking_combined_pdf(booking, event)
        zf.writestr(f"{booking.booking_reference}_all_tickets.pdf", combined_pdf)
        for ticket in booking.tickets:
            single_pdf = build_single_ticket_pdf(ticket, event, ticket.category, booking)
            zf.writestr(f"tickets/{ticket.ticket_code}.pdf", single_pdf)
    return buf.getvalue()
