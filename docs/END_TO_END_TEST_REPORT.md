# End-to-End Test Report — Marlin Cay Platform

**Execution Date:** 2026-12-18
**Database:** Live PostgreSQL 16.15 (`marlin_cay_ticketing_test` & `marlin_cay_ticketing`)

---

## 1. Automated Backend & Concurrency Tests (`pytest`)
Command executed after final code edit:
```bash
cd backend && .venv/bin/pytest -v
```
**Observed Output:** `6 passed` in `1.30s` (exit code 0)

| Test Case | Scope Verified | Result |
| :--- | :--- | :--- |
| `test_01_admin_auth_refresh_rotation_and_logout` | Login, JWT access token, refresh token rotation, reuse detection revoking family, logout | PASSED |
| `test_02_rbac_permissions` | `super_admin`, `booking_manager`, `entry_staff` permission enforcement (`403`) | PASSED |
| `test_03_to_17_full_ticketing_lifecycle_and_concurrency` | Event creation/publish, category inventory, 5-ticket manual booking, individual QR tokens, inventory lock (`409` on overbook), single PDF, combined PDF, 6-file ZIP, partial->paid update, WhatsApp honest failure & mocked Resend delivery, public verify (no PII), valid/duplicate/cancelled scans, 6-thread concurrent scan, 8-thread concurrent booking issuance | PASSED |
| `test_18_reissue_refund_and_reports` | QR token rotation invalidating old QR, booking refund + ticket invalidation, live stats, overview report, CSV export | PASSED |
| `test_e2e_complete_real_world_flow` | Full 16-step client workflow: login -> event + PNG banner upload + publish -> VIP/Complimentary categories -> public website read -> manual partial booking -> edit customer -> record payment -> complimentary booking -> QR PNG & PDF -> mocked WhatsApp send + HMAC-signed webhook `delivered` -> public verify -> staff QR scan -> admin attendance update | PASSED |
| `test_security_hardening_checks` | Security headers, malicious `.png` magic-byte rejection (`400`), SQLi resistance, WebSocket auth enforcement (`1008` unauthed / accepted authed), unauthenticated scanner rejection (`401`), production weak-secret rejection | PASSED |

---

## 2. Database Migration & Schema Drift Check
Commands executed:
```bash
cd backend && .venv/bin/alembic current && .venv/bin/alembic check
```
- `alembic current`: `3e0ebf0ee7d2 (head)`
- `alembic check`: `No new upgrade operations detected.`

---

## 3. Production Frontend Builds (`next build`) & Audit
All three frontends upgraded to `next@16.5.3` (`0` vulnerabilities in `npm audit`) and built:
- `frontend/website`: `npm run build` — **PASSED** (`/`, `/verify`, `/terms`, `/cancellation-policy`, `/privacy-policy`)
- `frontend/admin`: `npm run build` — **PASSED** (`/`, `/login`, `/bookings`, `/events`, `/live-entry`, `/notifications`, `/reports`, `/users`, `/audit-logs`)
- `frontend/scanner`: `npm run build` — **PASSED** (`/`, `/login`)

---

## 4. Live 4-Service Integration Smoke Check
Booted all 4 production-built processes simultaneously (`uvicorn` on `:8000`, `website` on `:3000`, `admin` on `:3001`, `scanner` on `:3002`) against seeded PostgreSQL 16:
- `HEAD` & `GET http://127.0.0.1:8000/health` -> `200 OK` with `x-content-type-options: nosniff`, `x-frame-options: DENY`, `referrer-policy: strict-origin-when-cross-origin`
- `GET http://127.0.0.1:3000/` -> SSR rendered `Marlin Cay Nocturne 2026`, `wa.me/` WhatsApp link, `tel:` Call link, zero checkout/Buy Now buttons
- `GET /verify`, `/terms`, `/cancellation-policy`, `/privacy-policy` -> `200 OK`
- `GET http://127.0.0.1:3001/` routes (`/login`, `/bookings`, `/events`, `/live-entry`, `/notifications`) -> `200 OK`
- `GET http://127.0.0.1:3002/` & `/login` -> `200 OK`; `/manifest.json` -> `CayScanner | display: standalone`

---

## 5. Mobile & Cross-Browser Scope Note
Desktop/SSR HTTP verification and responsive Tailwind layouts (`sm`/`md`/`lg`) and `window.isSecureContext` HTTPS camera guards were verified in code and live builds. **Physical hardware testing on Android Chrome and iPhone Safari (camera autofocus in low-light venue conditions and iOS "Add to Home Screen" PWA install)** was not executed in this headless macOS environment and must be completed during staging UAT (see `REMAINING_BLOCKERS.md`).
