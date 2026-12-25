from datetime import date, time, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.rbac import ALL_PERMISSIONS, ROLE_DEFINITIONS
from app.core.security import hash_password
from app.models.auth import Permission, Role, User
from app.models.event import Event, EventAnnouncement, EventImage
from app.models.ticket import TicketCategory


def seed_roles_and_permissions(db: Session) -> dict[str, Role]:
    perm_map: dict[str, Permission] = {}
    existing_perms = db.scalars(select(Permission)).all()
    for p in existing_perms:
        perm_map[p.code] = p

    for code, desc in ALL_PERMISSIONS.items():
        if code not in perm_map:
            p = Permission(code=code, description=desc)
            db.add(p)
            db.flush()
            perm_map[code] = p

    role_map: dict[str, Role] = {}
    existing_roles = db.scalars(select(Role)).all()
    for r in existing_roles:
        role_map[r.name] = r

    for role_name, cfg in ROLE_DEFINITIONS.items():
        role = role_map.get(role_name)
        if not role:
            role = Role(
                name=role_name,
                display_name=str(cfg["display_name"]),
                description=str(cfg["description"]),
            )
            db.add(role)
            db.flush()
            role_map[role_name] = role
        perm_codes: list[str] = cfg["permissions"]  # type: ignore[assignment]
        role.permissions = [perm_map[c] for c in perm_codes if c in perm_map]

    db.flush()
    return role_map


def seed_super_admin(db: Session, role_map: dict[str, Role]) -> User:
    settings = get_settings()
    existing = db.scalar(select(User).where(User.email == settings.SEED_ADMIN_EMAIL))
    if existing:
        return existing

    admin = User(
        email=settings.SEED_ADMIN_EMAIL,
        full_name=settings.SEED_ADMIN_NAME,
        password_hash=hash_password(settings.SEED_ADMIN_PASSWORD),
        role_id=role_map["super_admin"].id,
        is_active=True,
    )
    db.add(admin)
    db.flush()
    return admin


def seed_sample_event_if_empty(db: Session) -> Event | None:
    existing_event = db.scalar(select(Event).limit(1))
    if existing_event:
        return existing_event

    event_date = date(2026, 12, 31)
    event = Event(
        slug="sound-of-sands-3-0",
        name="Sound of Sands 3.0",
        subtitle="New Year's Eve Waterfront Sound, Techno & Visual Showcase",
        description=(
            "Ring in 2027 on the private shoreline of Marlin Cay. "
            "Curated live techno & electronic DJ sets, bespoke culinary pavilions, architectural light "
            "installations, and VIP marina lounges under the New Year's Eve sky."
        ),
        about_content=(
            "Sound of Sands 3.0 brings together 800 guests for an unforgettable New Year's Eve "
            "waterfront gathering of live electronic music, coastal gastronomy, and stage production. "
            "Designed around intimate hospitality and seamless concierge-assisted entry, every booking "
            "is personally confirmed by our desk and issued with encrypted individual QR passes."
        ),
        highlights=[
            {
                "title": "Waterfront Main Stage",
                "description": "Quadraphonic spatial audio and shoreline lighting curated by international sound designers.",
                "icon": "sparkles",
            },
            {
                "title": "Chef's Harbor Pavilions",
                "description": "Artisanal coastal tasting counters and signature mixology bars across the deck.",
                "icon": "utensils",
            },
            {
                "title": "Private VIP Marina Lounge",
                "description": "Elevated seating, dedicated concierge service, and priority valet & gate access.",
                "icon": "crown",
            },
            {
                "title": "Zero-Queue QR Entry",
                "description": "Individual encrypted QR passes verified at dedicated gates in under two seconds.",
                "icon": "qr-code",
            },
        ],
        faqs=[
            {
                "question": "How do I book tickets for Sound of Sands 3.0?",
                "answer": (
                    "Select your preferred pass category and reach our concierge directly via Call or WhatsApp. "
                    "Once your payment is verified by our desk, your individual QR-coded PDF passes are issued "
                    "and delivered directly to your WhatsApp and email."
                ),
            },
            {
                "question": "If I book 4 tickets together, do we get separate QR codes?",
                "answer": (
                    "Yes. Every attendee receives an individual ticket with a unique, single-use encrypted QR code "
                    "so guests in your party can even arrive at different times."
                ),
            },
            {
                "question": "Can I verify if my ticket is authentic before the event?",
                "answer": (
                    "Yes. Visit our Verify Ticket page and enter your Ticket ID (e.g., TKT-2026-XXXXXX) to confirm "
                    "that your pass is active and valid."
                ),
            },
            {
                "question": "What is the dress code and age requirement?",
                "answer": (
                    "Smart evening / resort formal attire is recommended. Guests must be 21+ with valid government-issued "
                    "photo ID matching the booking details."
                ),
            },
        ],
        event_date=event_date,
        start_time=time(19, 30),
        end_time=time(2, 0),
        venue_name="Marlin Cay Beach Resort",
        venue_address="Bheemili Beach Rd, opposite Erramatti Dibbalu, Nerellavalasa Rural, Andhra Pradesh 531163",
        city="Visakhapatnam",
        google_maps_url="https://www.google.com/maps/search/?api=1&query=Marlin+Cay+Beach+Resort+Bheemili+Beach+Rd+opposite+Erramatti+Dibbalu+Nerellavalasa+Rural+Andhra+Pradesh+531163",
        google_maps_embed_url="https://www.google.com/maps?q=Marlin+Cay+Beach+Resort,Bheemili+Beach+Rd,Nerellavalasa+Rural,Andhra+Pradesh+531163&z=15&output=embed",
        banner_url="/images/hero-techno-dj.jpg",
        organizer_name="Marlin Cay Hospitality & Events",
        organizer_phone="+916301524134, +916304135338, +916304442542",
        organizer_whatsapp="+916301524134, +916304135338, +916304442542",
        organizer_email="concierge@marlincay.example.com",
        total_capacity=800,
        status="published",
        is_featured=True,
        terms_and_conditions=(
            "1. A valid event pass is mandatory for entry. Each pass is valid only for the specified package and number of guests.\n"
            "2. Passes are non-refundable for voluntary cancellations and no-shows, subject to applicable law.\n"
            "3. Management reserves the right to refuse entry or remove guests for misconduct, intoxication or inappropriate behaviour.\n"
            "4. Outside food, beverages, weapons and illegal substances are strictly prohibited.\n"
            "5. All guests are subject to security checks and must follow venue safety regulations.\n"
            "6. Management shall not be responsible for the loss or theft of personal belongings, except where legally liable.\n"
            "7. Guests shall be held responsible for any damage caused to venue property through negligence or misconduct.\n"
            "8. Alcohol service is strictly subject to applicable excise regulations and permitted timings.\n"
            "9. Management reserves the right to modify event timings or artist line-up due to unforeseen circumstances, subject to applicable consumer rights.\n"
            "10. The event is subject to statutory permissions and government regulations.\n\n"
            "DRINK RESPONSIBLY | DO NOT DRINK & DRIVE"
        ),
        cancellation_policy=(
            "Confirmed bookings may be cancelled up to 72 hours before event doors open for a full refund, "
            "processed manually by our booking desk. Cancellations within 72 hours are non-refundable unless "
            "the event is rescheduled or cancelled by the organizer. All cancelled tickets are immediately invalidated."
        ),
        privacy_policy=(
            "Customer contact details (name, phone number, email, city) are collected exclusively to process "
            "manual bookings, deliver official PDF tickets via WhatsApp/email, and verify gate entry. We never "
            "sell personal data or expose private customer details on public verification pages."
        ),
        entry_instructions=(
            "• Arrive 30 minutes prior to your preferred set.\n"
            "• Tables: First come, first serve.\n"
            "• Keep your PDF ticket brightness high on your phone or carry a clear printed copy.\n"
            "• Do not share your QR code publicly; each code works once."
        ),
    )
    db.add(event)
    db.flush()

    categories = [
        TicketCategory(
            event_id=event.id,
            name="Entry Pass",
            slug="entry-pass",
            price=Decimal("1199.00"),
            currency="INR",
            description="Non-alcoholic festival admission pass with 1 starter and unlimited main course.",
            benefits=["No Alcohol", "1 Starter", "Unlimited Main Course"],
            total_allocated=200,
            issued_quantity=0,
            status="active",
            sort_order=0,
        ),
        TicketCategory(
            event_id=event.id,
            name="Stags",
            slug="stags",
            price=Decimal("1999.00"),
            currency="INR",
            description="Single-guest pass with 500ml beers, shot, starter, and unlimited main course.",
            benefits=["2 Beers (500ml)", "1 Shot", "1 Starter", "Unlimited Main Course"],
            total_allocated=200,
            issued_quantity=0,
            status="active",
            sort_order=1,
        ),
        TicketCategory(
            event_id=event.id,
            name="Couple",
            slug="couple",
            price=Decimal("2999.00"),
            currency="INR",
            description="Couple admission pass with 500ml beers, shots, starters, and unlimited main course.",
            benefits=["4 Beers (500ml)", "2 Shots", "2 Starters", "Unlimited Main Course"],
            total_allocated=150,
            issued_quantity=0,
            status="active",
            sort_order=2,
        ),
        TicketCategory(
            event_id=event.id,
            name="4 Pax",
            slug="4-pax",
            price=Decimal("7999.00"),
            currency="INR",
            description="Group table for 4 guests. Whiskey: Royal Stag / Blends Pride; Beers: 500ml.",
            benefits=["1 Whiskey Bottle / 8 Beers (500ml)", "4 Shots", "4 Starters", "Unlimited Main Course"],
            total_allocated=60,
            issued_quantity=0,
            status="active",
            sort_order=3,
        ),
        TicketCategory(
            event_id=event.id,
            name="6 Pax",
            slug="6-pax",
            price=Decimal("14999.00"),
            currency="INR",
            description="Group pass for 6 guests. Premium Whiskey: Ballantine’s / Jameson / Black Dog / Teacher’s.",
            benefits=["1 Premium Whiskey Bottle / 12 Beers & 6 Shots", "6 Shots", "6 Starters", "Unlimited Main Course"],
            total_allocated=40,
            issued_quantity=0,
            status="active",
            sort_order=4,
        ),
        TicketCategory(
            event_id=event.id,
            name="10 Pax",
            slug="10-pax",
            price=Decimal("24999.00"),
            currency="INR",
            description="Group pass for 10 guests. Premium Whiskey: Ballantine’s / Jameson / Black Dog / Teacher’s.",
            benefits=["2 Premium Whiskey Bottles / 20 Beers (500ml)", "10 Shots", "10 Starters", "Unlimited Main Course"],
            total_allocated=20,
            issued_quantity=0,
            status="active",
            sort_order=5,
        ),
        TicketCategory(
            event_id=event.id,
            name="20 Pax",
            slug="20-pax",
            price=Decimal("49999.00"),
            currency="INR",
            description="Exclusive ultra-VIP table for 20 guests (Only 2 available). Premium Whiskey + 1 Vodka Bottle.",
            benefits=["4 Premium Whiskey Bottles / 25 Beers (500ml)", "1 Vodka Bottle", "20 Starters", "Unlimited Main Course"],
            total_allocated=2,
            issued_quantity=0,
            status="active",
            sort_order=6,
        ),
        TicketCategory(
            event_id=event.id,
            name="VIP Lounge 4 Seating",
            slug="vip-lounge-4-seating",
            price=Decimal("8999.00"),
            currency="INR",
            description="Reserved VIP Lounge seating pass for 4 guests.",
            benefits=["VIP Lounge Seating", "4 Guests Included"],
            total_allocated=25,
            issued_quantity=0,
            status="active",
            sort_order=7,
        ),
        TicketCategory(
            event_id=event.id,
            name="VIP Lounge 6 Seating",
            slug="vip-lounge-6-seating",
            price=Decimal("15999.00"),
            currency="INR",
            description="Reserved VIP Lounge seating pass for 6 guests.",
            benefits=["VIP Lounge Seating", "6 Guests Included"],
            total_allocated=20,
            issued_quantity=0,
            status="active",
            sort_order=8,
        ),
    ]
    db.add_all(categories)

    gallery = [
        EventImage(
            event_id=event.id,
            image_url="/images/gallery-stage.jpg",
            caption="Main Waterfront Acoustic & Light Pavilion",
            image_type="gallery",
            display_order=1,
        ),
        EventImage(
            event_id=event.id,
            image_url="/images/gallery-lounge.jpg",
            caption="Private VIP Marina Deck at Dusk",
            image_type="gallery",
            display_order=2,
        ),
        EventImage(
            event_id=event.id,
            image_url="/images/gallery-culinary.jpg",
            caption="Chef's Harbor Tasting Counters",
            image_type="gallery",
            display_order=3,
        ),
    ]
    db.add_all(gallery)

    announcement = EventAnnouncement(
        event_id=event.id,
        title="Sound of Sands 3.0 — Passes Now Open",
        content=(
            "Join us 7:30 PM onwards on 31 December 2026 at Marlin Cay Beach Resort. "
            "Limited 20 Pax tables (only 2 available)."
        ),
        is_active=True,
    )
    db.add(announcement)
    db.flush()
    return event
