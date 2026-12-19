# Testing & Verification Report

## 1. Backend Integration & Concurrency Tests (`pytest`)
Executed against live PostgreSQL 16 (`marlin_cay_ticketing_test`) via FastAPI `TestClient` and multi-threaded `ThreadPoolExecutor`:

Command:
```bash
cd backend && .venv/bin/pytest -v tests/test_platform.py
```

Result: **`4 passed` (exit code 0, 1.06s)**

Verified coverage across all 18 scenarios:
1. **Admin Authentication**: Argon2 password verification, short-lived JWT access tokens, refresh token rotation, reuse detection revoking token family, and logout.
2. **Role-Based Access Control (RBAC)**: Verified `super_admin`, `booking_manager`, and `entry_staff` permission boundaries (`403 Forbidden` on unauthorized routes).
3. **Event Creation & Lifecycle**: Draft creation, publish workflow, and `/public/events/active` exposure.
4. **Ticket Category Management**: Category creation, inventory tracking, and pricing configuration.
5. **Manual Booking**: Partial payment creation, customer fields, booking reference sequence generation (`EVT-YYYY-XXXX`).
6. **Inventory Restrictions**: Over-booking beyond remaining `total_allocated` rejected with `409 Conflict`.
7. **Individual QR Generation**: Booking 5 VIP tickets generated 5 separate `Ticket` records with 5 distinct `ticket_code`s and 5 distinct tokens.
8. **QR Uniqueness & Security**: Verified `token_hash` differs from raw token and neither PII nor `ticket_code` is encoded inside the QR token payload.
9. **Ticket PDF & ZIP Generation**: Verified individual ticket PDF (`%PDF-`), combined multi-page booking PDF (`%PDF-`), and ZIP archive containing 6 files (1 combined + 5 individual PDFs).
10. **Payment Status Updates**: Recording balance payment automatically transitioned `partially_paid` to `paid`.
11. **WhatsApp & Email Integration**: Verified honest `failed` status with explicit credential error when WhatsApp Cloud API credentials are absent, and `sent` status with provider ID when Email (Resend) API responds HTTP 200.
12. **Valid QR Scanning**: Returned `VALID_TICKET`, attendee name, category, and entry timestamp.
13. **Duplicate QR Scanning**: Second scan of same token returned `ALREADY_SCANNED` with previous check-in timestamp.
14. **Cancelled Ticket Scanning**: Cancelling a booking invalidated its ticket; subsequent scan returned `INVALID_TICKET` (`result=cancelled`).
15. **Concurrent QR Scanning**: 6 concurrent threads scanning the exact same ticket simultaneously resulted in **1 `VALID_TICKET`** and **5 `ALREADY_SCANNED`**.
16. **Concurrent Ticket Issuance**: 8 concurrent threads each requesting 2 tickets against 5 remaining capacity resulted in **2 succeeded (`201`, 4 tickets issued)** and **6 rejected (`409`)**, with `issued_quantity <= total_allocated` preserved. (Note: caught and fixed both a booking reference sequence race and a PostgreSQL `FOR KEY SHARE` -> `FOR UPDATE` FK deadlock by locking categories prior to inserting `booking_items`).
17. **Public Ticket Verification**: Returned safe public status without exposing email/phone and without marking the ticket used.
18. **Reissue, Refund & Reports**: Verified QR token rotation invalidates old QR tokens, refund invalidates active tickets, and overview/live-stats/CSV endpoints return accurate database counts.

## 2. Frontend Production Builds (`next build`)
All three Next.js TypeScript applications were built and type-checked:
- `frontend/website`: `npm run build` -> **Passed (exit code 0, 8/8 routes)**
- `frontend/admin`: `npm run build` -> **Passed (exit code 0, 12/12 routes)**
- `frontend/scanner`: `npm run build` -> **Passed (exit code 0, 5/5 routes)**
