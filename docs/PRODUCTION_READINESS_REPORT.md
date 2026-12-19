# Production Readiness Report — Marlin Cay Platform

**Audit Date:** 2026-12-18
**Scope:** Independent architecture, code, security, UI completeness, dependency, and deployment audit across `backend/`, `frontend/website/`, `frontend/admin/`, `frontend/scanner/`, `database/`, and deployment configurations.

---

## Executive Summary

The Marlin Cay Event Ticketing & QR Entry Management Platform was audited independently after initial implementation. Several critical, high, and medium issues were identified and resolved during the audit (detailed below).

**Readiness Status:** **Conditionally Ready for Staging / Production Deployment** once external provider credentials (`WHATSAPP_*`, `RESEND_API_KEY`/`SMTP_*`), production domain secrets, and physical iOS/Android camera UAT on an HTTPS origin are completed (tracked in [REMAINING_BLOCKERS.md](file:///Users/javedsayed/Downloads/Marlin%20Cay/docs/REMAINING_BLOCKERS.md)).

---

## Findings & Remediations by Severity

### Critical
1. **Vulnerable Next.js / PostCSS Dependency (`next@14.2.21`) — RESOLVED**
   - **Finding:** `npm audit` reported 1 Critical (`next`) and 1 High (`postcss`) vulnerability across all three frontend apps.
   - **Remediation:** Upgraded `frontend/website`, `frontend/admin`, and `frontend/scanner` to `next@16.5.3`. Re-ran `npm audit` -> **0 vulnerabilities** (`critical: 0, high: 0, moderate: 0, low: 0`) across all three apps, and rebuilt all three apps (`npm run build` passed).

### High
2. **Unauthenticated Live Entry WebSocket (`/api/v1/ws/events/{event_id}/entry`) — RESOLVED**
   - **Finding:** The WebSocket endpoint previously accepted connections without JWT verification or RBAC checks, exposing real-time attendee check-in broadcasts.
   - **Remediation:** Updated `entry_updates_websocket` in [scanner.py](file:///Users/javedsayed/Downloads/Marlin%20Cay/backend/app/api/v1/scanner.py) to validate JWT access token (`?token=` or `Authorization: Bearer`) and enforce `super_admin` or `entry:read` permission before `accept()`, releasing the DB connection back to the pool prior to entering the message loop. Updated [live-entry/page.tsx](file:///Users/javedsayed/Downloads/Marlin%20Cay/frontend/admin/src/app/live-entry/page.tsx) to supply the JWT token.
3. **Unverified WhatsApp Webhook Signature (`POST /api/v1/notifications/webhooks/whatsapp`) — RESOLVED**
   - **Finding:** Delivery webhook accepted unverified POST payloads without checking Meta's `X-Hub-Signature-256` HMAC-SHA256 signature.
   - **Remediation:** Added `WHATSAPP_APP_SECRET` in [config.py](file:///Users/javedsayed/Downloads/Marlin%20Cay/backend/app/core/config.py) and HMAC-SHA256 verification via `hmac.compare_digest` in [notifications.py](file:///Users/javedsayed/Downloads/Marlin%20Cay/backend/app/api/v1/notifications.py) (rejects unsigned/invalid requests with `403`, and fails closed in `APP_ENV=production` if secret is unset).
4. **Missing HTTP Security Headers Middleware — RESOLVED**
   - **Finding:** Responses lacked `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and production `Strict-Transport-Security`.
   - **Remediation:** Implemented `SecurityHeadersMiddleware` in [security.py](file:///Users/javedsayed/Downloads/Marlin%20Cay/backend/app/middleware/security.py) and registered it in [main.py](file:///Users/javedsayed/Downloads/Marlin%20Cay/backend/app/main.py).

### Medium
5. **Admin Protected Downloads Lacked Token Refresh Retry — RESOLVED**
   - **Finding:** `downloadProtectedFile` and `fetchProtectedImageUrl` in [api.ts](file:///Users/javedsayed/Downloads/Marlin%20Cay/frontend/admin/src/lib/api.ts) did not retry with refresh-token rotation after `401`.
   - **Remediation:** Unified behind `fetchWithAuth` with automatic refresh retry.
6. **Incomplete Admin UI Controls for Existing Backend Endpoints — RESOLVED**
   - **Finding:** Several implemented backend endpoints had no UI trigger in the Admin Dashboard.
   - **Remediation:**
     - Added **Edit Customer** modal (`PATCH /bookings/{id}`), **Payment & Refund History** ledger, per-ticket **WhatsApp/Email** buttons, and `?new=1` query handling in [bookings/page.tsx](file:///Users/javedsayed/Downloads/Marlin%20Cay/frontend/admin/src/app/bookings/page.tsx).
     - Added **Delete Image**, **Delete Empty Category**, and **Entry Instructions / Terms / Cancellation / Privacy** editors in [events/page.tsx](file:///Users/javedsayed/Downloads/Marlin%20Cay/frontend/admin/src/app/events/page.tsx).
     - Added **Edit User / Role** modal (`PATCH /auth/users/{id}`) in [users/page.tsx](file:///Users/javedsayed/Downloads/Marlin%20Cay/frontend/admin/src/app/users/page.tsx).
     - Prevented self-deactivation in [auth.py](file:///Users/javedsayed/Downloads/Marlin%20Cay/backend/app/api/v1/auth.py) and added rate limiting to `/auth/refresh`.
7. **Scanner HTTPS Guard & Server Logout — RESOLVED**
   - **Finding:** Scanner did not explicitly warn when accessed over non-HTTPS origin (`!window.isSecureContext`) and did not revoke refresh tokens on Exit.
   - **Remediation:** Added explicit `window.isSecureContext` and `navigator.mediaDevices` checks plus `/auth/logout` call in [scanner/src/app/page.tsx](file:///Users/javedsayed/Downloads/Marlin%20Cay/frontend/scanner/src/app/page.tsx).
8. **Health Check `HEAD` Support — RESOLVED**
   - **Finding:** `curl -I /health` returned `405 Method Not Allowed`.
   - **Remediation:** Updated `/health` in [main.py](file:///Users/javedsayed/Downloads/Marlin%20Cay/backend/app/main.py) to allow `GET` and `HEAD`.

### Low
9. **Public Verification Deep Link Support — RESOLVED**
   - Added `?id=` / `?ticket=` query parameter prefill and auto-verification in [verify/page.tsx](file:///Users/javedsayed/Downloads/Marlin%20Cay/frontend/website/src/app/verify/page.tsx).
10. **Deleted Banner Cleanup & Soft-Delete Timestamp**
    - Cleared `event.banner_url` when its banner `EventImage` is deleted and used `datetime.now(timezone.utc)` for category soft deletion in [events.py](file:///Users/javedsayed/Downloads/Marlin%20Cay/backend/app/api/v1/events.py).
    - **Open Low Item:** `React 18.3.1` with `next@16.5.3` builds cleanly, though Next 16 logs a deprecation notice advising a future upgrade to React 19 before Next 17. Also, `/uploads` uses local container disk by default; for multi-instance horizontal scaling on Railway, attach a persistent Railway Volume at `/app/uploads` or migrate media storage to S3/R2.
