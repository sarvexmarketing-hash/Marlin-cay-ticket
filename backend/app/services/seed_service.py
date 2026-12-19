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
        slug="sounds-of-sands-2027",
        name="Sounds of Sands 2027",
        subtitle="New Year's Eve Waterfront Sound, Techno & Visual Showcase",
        description=(
            "Ring in 2027 on the private shoreline of Marlin Cay. "
            "Curated live techno & electronic DJ sets, bespoke culinary pavilions, architectural light "
            "installations, and VIP marina lounges under the New Year's Eve sky."
        ),
        about_content=(
            "Sounds of Sands 2027 brings together 800 guests for an unforgettable New Year's Eve "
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
                "question": "How do I book tickets for Sounds of Sands 2027?",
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
        start_time=time(19, 0),
        end_time=time(2, 0),
        venue_name="Marlin Cay Beach Resort",
        venue_address="Bheemili Beach Rd, opposite Erramatti Dibbalu, Nerellavalasa Rural, Andhra Pradesh 531163",
        city="Visakhapatnam",
        google_maps_url="https://www.google.com/maps/search/?api=1&query=Marlin+Cay+Beach+Resort+Bheemili+Beach+Rd+opposite+Erramatti+Dibbalu+Nerellavalasa+Rural+Andhra+Pradesh+531163",
        google_maps_embed_url="https://www.google.com/maps?q=Marlin+Cay+Beach+Resort,Bheemili+Beach+Rd,Nerellavalasa+Rural,Andhra+Pradesh+531163&z=15&output=embed",
        banner_url="/images/hero-techno-dj.jpg",
        organizer_name="Marlin Cay Hospitality & Events",
        organizer_phone="+916304442542, +916301524134, +916304135338",
        organizer_whatsapp="+916304442542, +916301524134, +916304135338",
        organizer_email="concierge@marlincay.example.com",
        total_capacity=800,
        status="published",
        is_featured=True,
        terms_and_conditions=(
            "1. Admission is strictly via a valid, active individual QR pass issued by Marlin Cay Events.\n"
            "2. Each QR code permits a single entry and becomes invalid immediately upon check-in.\n"
            "3. Guests must carry a valid government-issued photo ID for verification at the gate.\n"
            "4. Management reserves the right of admission and may enforce venue safety guidelines."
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
            "• Keep your PDF ticket brightness high on your phone or carry a clear printed copy.\n"
            "• Do not share your QR code publicly; each code works once."
        ),
    )
    db.add(event)
    db.flush()

    categories = [
        TicketCategory(
            event_id=event.id,
            name="Normal",
            slug="normal",
            price=Decimal("999.00"),
            currency="INR",
            description="Single-guest entry pass with starter and 2 servings of main course per person.",
            benefits=["Starter", "2 servings of main course per person*"],
            total_allocated=250,
            issued_quantity=0,
            status="active",
            sort_order=1,
        ),
        TicketCategory(
            event_id=event.id,
            name="Stag",
            slug="stag",
            price=Decimal("1499.00"),
            currency="INR",
            description="Single-guest celebration pass with beer, shot, starter, and 2 servings of main course per person.",
            benefits=["1 Beer", "1 Shot", "1 Starter", "2 servings of main course per person*"],
            total_allocated=150,
            issued_quantity=0,
            status="active",
            sort_order=2,
        ),
        TicketCategory(
            event_id=event.id,
            name="Couple",
            slug="couple",
            price=Decimal("2499.00"),
            currency="INR",
            description="Admission package for two guests with drinks, starters, and 2 servings of main course per person.",
            benefits=["2 Beers", "2 Shots", "2 Starters", "2 servings of main course per person*"],
            total_allocated=150,
            issued_quantity=0,
            status="active",
            sort_order=3,
        ),
        TicketCategory(
            event_id=event.id,
            name="Trio",
            slug="trio",
            price=Decimal("4499.00"),
            currency="INR",
            description="Curated group pass for three guests with rounds, starters, and 2 servings of main course per person.",
            benefits=["3 Beers", "3 Shots", "3 Starters", "2 servings of main course per person*"],
            total_allocated=100,
            issued_quantity=0,
            status="active",
            sort_order=4,
        ),
        TicketCategory(
            event_id=event.id,
            name="Group of 4",
            slug="group-of-4",
            price=Decimal("7499.00"),
            currency="INR",
            description="Reserved crew package for four guests with 1 Premium Bottle Whiskey and 2 servings of main course per person.",
            benefits=[
                "1 Premium Bottle Whiskey",
                "4 Shots",
                "4 Starters",
                "2 servings of main course per person*",
            ],
            total_allocated=75,
            issued_quantity=0,
            status="active",
            sort_order=5,
        ),
        TicketCategory(
            event_id=event.id,
            name="Group of 6",
            slug="group-of-6",
            price=Decimal("10999.00"),
            currency="INR",
            description="Elevated crew package for six guests with 1 Ultra Premium Bottle Whiskey and 2 servings of main course per person.",
            benefits=[
                "1 Ultra Premium Bottle Whiskey",
                "6 Shots",
                "6 Starters",
                "2 servings of main course per person*",
            ],
            total_allocated=50,
            issued_quantity=0,
            status="active",
            sort_order=6,
        ),
        TicketCategory(
            event_id=event.id,
            name="Group of 10",
            slug="group-of-10",
            price=Decimal("19999.00"),
            currency="INR",
            description="Flagship ten-guest celebration table with 2 Ultra Premium Bottle Whiskey and 2 servings of main course per person.",
            benefits=[
                "2 Ultra Premium Bottle Whiskey",
                "10 Shots",
                "10 Starters",
                "2 servings of main course per person*",
            ],
            total_allocated=25,
            issued_quantity=0,
            status="active",
            sort_order=7,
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
        title="Early Bird & VIP Reservations Now Open",
        content=(
            "Reach our concierge desk via Call or WhatsApp to reserve your New Year's Eve passes. "
            "Doors open at 7:00 PM on 31 December 2026."
        ),
        is_active=True,
    )
    db.add(announcement)
    db.flush()
    return event
