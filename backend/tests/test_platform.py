import io
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date, time, timedelta
from unittest.mock import MagicMock, patch

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import decrypt_qr_token
from app.models.ticket import Ticket, TicketCategory
from tests.conftest import TestingSessionLocal

API = "/api/v1"


def login_user(client, email: str, password: str) -> dict:
    resp = client.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()


def auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_01_admin_auth_refresh_rotation_and_logout(client):
    settings = get_settings()
    tokens = login_user(client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD)
    assert tokens["access_token"]
    assert tokens["refresh_token"]
    assert tokens["user"]["role_name"] == "super_admin"

    # Refresh token rotation
    r1 = client.post(f"{API}/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert r1.status_code == 200
    rotated = r1.json()
    assert rotated["refresh_token"] != tokens["refresh_token"]

    # Reuse of old refresh token must fail and revoke family
    r_reuse = client.post(f"{API}/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert r_reuse.status_code == 401

    # Logout with fresh login
    fresh = login_user(client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD)
    out = client.post(
        f"{API}/auth/logout",
        json={"refresh_token": fresh["refresh_token"]},
        headers=auth_headers(fresh["access_token"]),
    )
    assert out.status_code == 200


def test_02_rbac_permissions(client):
    settings = get_settings()
    admin_tok = login_user(client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD)["access_token"]

    # Create Booking Manager and Entry Staff
    bm = client.post(
        f"{API}/auth/users",
        json={
            "email": "booking.mgr@marlincay.example.com",
            "full_name": "Booking Desk",
            "password": "StrongPass!2026",
            "role_name": "booking_manager",
        },
        headers=auth_headers(admin_tok),
    )
    assert bm.status_code == 201, bm.text

    es = client.post(
        f"{API}/auth/users",
        json={
            "email": "gate.staff@marlincay.example.com",
            "full_name": "Gate Alpha Staff",
            "password": "StrongPass!2026",
            "role_name": "entry_staff",
        },
        headers=auth_headers(admin_tok),
    )
    assert es.status_code == 201, es.text

    bm_tok = login_user(client, "booking.mgr@marlincay.example.com", "StrongPass!2026")["access_token"]
    es_tok = login_user(client, "gate.staff@marlincay.example.com", "StrongPass!2026")["access_token"]

    # Entry staff cannot create users or events or bookings
    assert client.get(f"{API}/auth/users", headers=auth_headers(es_tok)).status_code == 403
    assert client.get(f"{API}/bookings", headers=auth_headers(es_tok)).status_code == 403

    # Booking manager cannot manage users or create events
    assert client.get(f"{API}/auth/users", headers=auth_headers(bm_tok)).status_code == 403


def test_03_to_17_full_ticketing_lifecycle_and_concurrency(client, db_session: Session):
    settings = get_settings()
    admin_tok = login_user(client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD)["access_token"]
    bm_tok = login_user(client, "booking.mgr@marlincay.example.com", "StrongPass!2026")["access_token"]
    es_tok = login_user(client, "gate.staff@marlincay.example.com", "StrongPass!2026")["access_token"]

    # 3. Event creation & publish
    ev_resp = client.post(
        f"{API}/events",
        json={
            "name": "Marlin Cay Test Gala 2026",
            "subtitle": "Luxury Waterfront Test Event",
            "description": "Production verification event for Marlin Cay.",
            "event_date": (date.today() + timedelta(days=15)).isoformat(),
            "start_time": "19:00:00",
            "end_time": "23:30:00",
            "venue_name": "Harbor Pavilion",
            "venue_address": "Pier 4, Colaba",
            "city": "Mumbai",
            "organizer_name": "Marlin Cay",
            "organizer_phone": "+919820012345",
            "organizer_whatsapp": "+919820012345",
            "organizer_email": "concierge@marlincay.example.com",
            "total_capacity": 100,
            "status": "draft",
        },
        headers=auth_headers(admin_tok),
    )
    assert ev_resp.status_code == 201, ev_resp.text
    event_id = ev_resp.json()["id"]

    pub = client.post(f"{API}/events/{event_id}/publish", headers=auth_headers(admin_tok))
    assert pub.status_code == 200
    assert pub.json()["status"] == "published"

    # Public active event endpoint returns published event
    pub_active = client.get(f"{API}/public/events/active")
    assert pub_active.status_code == 200
    assert pub_active.json()["id"] == event_id

    # 4. Ticket Category Management
    vip_resp = client.post(
        f"{API}/events/{event_id}/categories",
        json={
            "name": "VIP",
            "price": "1999.00",
            "description": "VIP lounge access",
            "benefits": ["Fast-track gate", "Private bar"],
            "total_allocated": 10,
            "status": "active",
            "sort_order": 1,
        },
        headers=auth_headers(admin_tok),
    )
    assert vip_resp.status_code == 201, vip_resp.text
    vip_cat_id = vip_resp.json()["id"]

    race_resp = client.post(
        f"{API}/events/{event_id}/categories",
        json={
            "name": "Limited Race",
            "price": "999.00",
            "total_allocated": 5,
            "status": "active",
            "sort_order": 2,
        },
        headers=auth_headers(admin_tok),
    )
    assert race_resp.status_code == 201
    race_cat_id = race_resp.json()["id"]

    # 5 & 7 & 8. Manual booking of 5 VIP tickets -> 5 individual unique QR tickets
    b1_resp = client.post(
        f"{API}/bookings",
        json={
            "event_id": event_id,
            "customer_name": "Aarav Mehta",
            "customer_phone": "+919811122233",
            "customer_email": "aarav@example.com",
            "customer_city": "Mumbai",
            "items": [{"category_id": vip_cat_id, "quantity": 5}],
            "discount_amount": "0.00",
            "payment_method": "upi",
            "payment_status": "partially_paid",
            "paid_amount": "4000.00",
            "payment_reference": "UPI-TEST-01",
            "confirm_immediately": True,
        },
        headers=auth_headers(bm_tok),
    )
    assert b1_resp.status_code == 201, b1_resp.text
    b1 = b1_resp.json()
    assert b1["status"] == "confirmed"
    assert b1["payment_status"] == "partially_paid"
    assert len(b1["tickets"]) == 5

    ticket_codes = [t["ticket_code"] for t in b1["tickets"]]
    assert len(set(ticket_codes)) == 5

    # Inspect DB tickets: unique hashes, raw token has no PII/ticket code
    db_tickets = db_session.scalars(select(Ticket).where(Ticket.booking_id == b1["id"])).all()
    assert len({t.token_hash for t in db_tickets}) == 5
    raw_tokens = [decrypt_qr_token(t.qr_token_encrypted) for t in db_tickets]
    assert len(set(raw_tokens)) == 5
    for t, raw in zip(db_tickets, raw_tokens):
        assert raw != t.token_hash
        assert t.ticket_code not in raw
        assert "Aarav" not in raw

    # 6. Inventory restriction: only 5 VIP remain, requesting 6 must fail
    over_resp = client.post(
        f"{API}/bookings",
        json={
            "event_id": event_id,
            "customer_name": "Over Book",
            "customer_phone": "+919800000000",
            "items": [{"category_id": vip_cat_id, "quantity": 6}],
            "payment_method": "cash",
            "payment_status": "paid",
        },
        headers=auth_headers(bm_tok),
    )
    assert over_resp.status_code == 409

    # 9. Ticket PDF & ZIP generation
    t0_id = b1["tickets"][0]["id"]
    single_pdf = client.get(f"{API}/tickets/{t0_id}/pdf", headers=auth_headers(bm_tok))
    assert single_pdf.status_code == 200
    assert single_pdf.content.startswith(b"%PDF-")

    combined_pdf = client.get(f"{API}/bookings/{b1['id']}/pdf", headers=auth_headers(bm_tok))
    assert combined_pdf.status_code == 200
    assert combined_pdf.content.startswith(b"%PDF-")

    zip_resp = client.get(f"{API}/bookings/{b1['id']}/zip", headers=auth_headers(bm_tok))
    assert zip_resp.status_code == 200
    with zipfile.ZipFile(io.BytesIO(zip_resp.content)) as zf:
        names = zf.namelist()
        assert len(names) == 6  # 1 combined + 5 individual

    # 10. Payment status update (partial -> paid)
    pay_resp = client.post(
        f"{API}/bookings/{b1['id']}/payments",
        json={"amount": "5995.00", "payment_method": "upi", "reference_number": "UPI-BAL-02"},
        headers=auth_headers(bm_tok),
    )
    assert pay_resp.status_code == 200
    assert pay_resp.json()["payment_status"] == "paid"

    # 11. WhatsApp & Email integration (honest failure when credentials missing, sent when mocked)
    wa_fail = client.post(
        f"{API}/notifications/whatsapp",
        json={"booking_id": b1["id"], "message_type": "ticket_delivery"},
        headers=auth_headers(bm_tok),
    )
    assert wa_fail.status_code == 200
    assert wa_fail.json()["status"] == "failed"
    assert "not configured" in wa_fail.json()["error_message"]

    with patch.object(settings, "RESEND_API_KEY", "re_test_key"), patch.object(
        settings, "EMAIL_PROVIDER", "resend"
    ), patch("app.services.notification_service.httpx.Client") as mock_http:
        mock_resp = MagicMock()
        mock_resp.json.return_value = {"id": "email_123"}
        mock_resp.raise_for_status.return_value = None
        mock_http.return_value.__enter__.return_value.post.return_value = mock_resp

        em_ok = client.post(
            f"{API}/notifications/email",
            json={"booking_id": b1["id"]},
            headers=auth_headers(bm_tok),
        )
        assert em_ok.status_code == 200
        assert em_ok.json()["status"] == "sent"
        assert em_ok.json()["provider_message_id"] == "email_123"

    # 17. Public ticket verification (safe info only, does not mark used)
    pub_verify = client.get(f"{API}/public/tickets/verify/{ticket_codes[0]}")
    assert pub_verify.status_code == 200
    pv = pub_verify.json()
    assert pv["valid"] is True
    assert pv["status"] == "active"
    assert "customer_email" not in pv
    assert "customer_phone" not in pv

    # 12. Valid QR scanning
    scan_ok = client.post(
        f"{API}/scanner/check-in",
        json={"qr_token": raw_tokens[0], "event_id": event_id, "gate_name": "Gate A"},
        headers=auth_headers(es_tok),
    )
    assert scan_ok.status_code == 200
    assert scan_ok.json()["status"] == "VALID_TICKET"
    assert scan_ok.json()["attendee_name"] == "Aarav Mehta"

    # 13. Duplicate QR scanning
    scan_dup = client.post(
        f"{API}/scanner/check-in",
        json={"qr_token": raw_tokens[0], "event_id": event_id, "gate_name": "Gate B"},
        headers=auth_headers(es_tok),
    )
    assert scan_dup.status_code == 200
    assert scan_dup.json()["status"] == "ALREADY_SCANNED"
    assert scan_dup.json()["previous_checkin_timestamp"] is not None

    # 14. Cancelled booking -> Cancelled ticket scanning
    b2_resp = client.post(
        f"{API}/bookings",
        json={
            "event_id": event_id,
            "customer_name": "Cancel Guest",
            "customer_phone": "+919822233344",
            "items": [{"category_id": vip_cat_id, "quantity": 1}],
            "payment_method": "cash",
            "payment_status": "paid",
        },
        headers=auth_headers(bm_tok),
    )
    assert b2_resp.status_code == 201
    b2_id = b2_resp.json()["id"]
    b2_ticket_id = b2_resp.json()["tickets"][0]["id"]
    b2_ticket_obj = db_session.get(Ticket, b2_ticket_id)
    b2_raw_token = decrypt_qr_token(b2_ticket_obj.qr_token_encrypted)

    cancel_resp = client.post(
        f"{API}/bookings/{b2_id}/cancel",
        json={"reason": "Customer requested cancellation"},
        headers=auth_headers(bm_tok),
    )
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "cancelled"

    scan_cancelled = client.post(
        f"{API}/scanner/check-in",
        json={"qr_token": b2_raw_token, "event_id": event_id},
        headers=auth_headers(es_tok),
    )
    assert scan_cancelled.status_code == 200
    assert scan_cancelled.json()["status"] == "INVALID_TICKET"
    assert scan_cancelled.json()["result"] == "cancelled"

    # 15. Concurrent scanning of ticket #2 (raw_tokens[1]): 6 threads race simultaneously
    def scan_worker():
        from fastapi.testclient import TestClient
        from app.main import app as fastapi_app

        with TestClient(fastapi_app) as c:
            r = c.post(
                f"{API}/scanner/check-in",
                json={"qr_token": raw_tokens[1], "event_id": event_id},
                headers=auth_headers(es_tok),
            )
            return r.json()["status"]

    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(lambda _: scan_worker(), range(6)))

    assert results.count("VALID_TICKET") == 1
    assert results.count("ALREADY_SCANNED") == 5

    # 16. Concurrent ticket issuance: 8 threads each try to book 2 of "Limited Race" (allocated=5)
    def issue_worker(idx: int):
        from fastapi.testclient import TestClient
        from app.main import app as fastapi_app

        with TestClient(fastapi_app) as c:
            r = c.post(
                f"{API}/bookings",
                json={
                    "event_id": event_id,
                    "customer_name": f"Race Guest {idx}",
                    "customer_phone": f"+9199000000{idx:02d}",
                    "items": [{"category_id": race_cat_id, "quantity": 2}],
                    "payment_method": "upi",
                    "payment_status": "paid",
                },
                headers=auth_headers(bm_tok),
            )
            return r.status_code

    with ThreadPoolExecutor(max_workers=8) as pool:
        statuses = list(pool.map(issue_worker, range(8)))

    assert statuses.count(201) == 2  # 2 * 2 = 4 tickets issued; 3rd of qty 2 exceeds remaining 1!
    assert statuses.count(409) == 6

    db_session.expire_all()
    race_cat = db_session.get(TicketCategory, race_cat_id)
    assert race_cat.issued_quantity == 4
    assert race_cat.issued_quantity <= race_cat.total_allocated


def test_18_reissue_refund_and_reports(client, db_session: Session):
    settings = get_settings()
    admin_tok = login_user(client, settings.SEED_ADMIN_EMAIL, settings.SEED_ADMIN_PASSWORD)["access_token"]
    bm_tok = login_user(client, "booking.mgr@marlincay.example.com", "StrongPass!2026")["access_token"]
    es_tok = login_user(client, "gate.staff@marlincay.example.com", "StrongPass!2026")["access_token"]

    events = client.get(f"{API}/events", headers=auth_headers(admin_tok)).json()
    event_id = events[0]["id"]
    vip_cat = next(c for c in events[0]["ticket_categories"] if c["name"] == "VIP")

    # Create booking of 2 VIP passes
    b_resp = client.post(
        f"{API}/bookings",
        json={
            "event_id": event_id,
            "customer_name": "Reissue Refund Guest",
            "customer_phone": "+919833344455",
            "items": [{"category_id": vip_cat["id"], "quantity": 2}],
            "payment_method": "bank_transfer",
            "payment_status": "paid",
        },
        headers=auth_headers(bm_tok),
    )
    assert b_resp.status_code == 201
    booking = b_resp.json()
    t0_id = booking["tickets"][0]["id"]
    t0_old_raw = decrypt_qr_token(db_session.get(Ticket, t0_id).qr_token_encrypted)

    # Reissue ticket #0 -> old token becomes invalid, new token works
    reissue = client.post(f"{API}/tickets/{t0_id}/reissue", headers=auth_headers(bm_tok))
    assert reissue.status_code == 200
    assert reissue.json()["reissue_count"] == 1

    db_session.expire_all()
    t0_new_raw = decrypt_qr_token(db_session.get(Ticket, t0_id).qr_token_encrypted)
    assert t0_new_raw != t0_old_raw

    old_scan = client.post(
        f"{API}/scanner/check-in",
        json={"qr_token": t0_old_raw, "event_id": event_id},
        headers=auth_headers(es_tok),
    )
    assert old_scan.status_code == 200
    assert old_scan.json()["status"] == "INVALID_TICKET"

    # Refund booking -> invalidates remaining active tickets
    refund = client.post(
        f"{API}/bookings/{booking['id']}/refund",
        json={"payment_method": "bank_transfer", "invalidate_tickets": True, "reason": "Unable to attend"},
        headers=auth_headers(bm_tok),
    )
    assert refund.status_code == 200
    assert refund.json()["status"] == "refunded"
    assert refund.json()["payment_status"] == "refunded"

    new_scan_after_refund = client.post(
        f"{API}/scanner/check-in",
        json={"qr_token": t0_new_raw, "event_id": event_id},
        headers=auth_headers(es_tok),
    )
    assert new_scan_after_refund.status_code == 200
    assert new_scan_after_refund.json()["status"] == "INVALID_TICKET"
    assert new_scan_after_refund.json()["result"] == "refunded"

    # Overview report & live entry stats & CSV export
    rep = client.get(f"{API}/reports/overview?event_id={event_id}", headers=auth_headers(admin_tok))
    assert rep.status_code == 200
    assert rep.json()["total_attendees_checked_in"] >= 2

    live = client.get(f"{API}/scanner/live-stats/{event_id}", headers=auth_headers(admin_tok))
    assert live.status_code == 200
    assert live.json()["total_checked_in"] >= 2

    csv_resp = client.get(f"{API}/reports/export/bookings?event_id={event_id}", headers=auth_headers(admin_tok))
    assert csv_resp.status_code == 200
    assert "Booking Reference" in csv_resp.text
