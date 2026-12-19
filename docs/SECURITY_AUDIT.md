# Security Audit Report — Marlin Cay Platform

**Audit Date:** 2026-12-18

---

## 1. Threat & Vulnerability Assessment

| Area | Control Implemented | Verification Status |
| :--- | :--- | :--- |
| **Password Storage** | Argon2 (`argon2-cffi`, time=2, memory=64MB) | Verified in `core/security.py` & tests |
| **Session & Token Rotation** | 15-min HS256 JWT access tokens + opaque SHA-256 hashed 7-day refresh tokens with `family_id` reuse revocation | Verified (`test_01_admin_auth_refresh_rotation_and_logout`) |
| **RBAC & Privilege Escalation** | Server-side `require_permission(...)` dependencies on all admin/scanner routes + self-deactivation guard | Verified (`test_02_rbac_permissions`) |
| **WebSocket Authorization** | JWT + `entry:read` permission verified on `/ws/events/{event_id}/entry` prior to accept | Verified (`test_security_hardening_checks`) |
| **QR Token Cryptography** | `MCY1.<secrets.token_urlsafe(32)>` (zero PII, zero sequential IDs), indexed via SHA-256 `token_hash`, encrypted at rest with Fernet | Verified (`test_03_to_17...`) |
| **Duplicate Check-In Race** | Atomic `UPDATE tickets SET status='used' WHERE id=:id AND status='active' RETURNING id` | Verified with 6 concurrent threads (1 valid, 5 rejected) |
| **Inventory Over-Issuance** | `SELECT ... FOR UPDATE` on `ticket_categories` before `booking_items` insert + DB `CHECK (issued_quantity <= total_allocated)` | Verified with 8 concurrent threads |
| **SQL Injection** | Parameterized SQLAlchemy 2.0 ORM queries; tested `' OR 1=1--` on search & public verify | Verified (`test_security_hardening_checks`) |
| **File Upload Validation** | Allowlist MIME (`image/jpeg`, `image/png`, `image/webp`), size cap (`MAX_UPLOAD_SIZE_MB`), and magic-byte verification rejecting disguised HTML/SVG | Verified (`test_security_hardening_checks`) |
| **Webhook Integrity** | `X-Hub-Signature-256` HMAC-SHA256 verification on WhatsApp delivery webhooks | Verified (`test_e2e_complete_real_world_flow`) |
| **Security Headers** | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `HSTS` in prod | Verified via `/health` headers & tests |
| **Secret Leakage** | `grep` across `frontend/` confirmed zero backend secrets in client bundles; production startup rejects weak/default `JWT_SECRET_KEY` and `QR_ENCRYPTION_KEY` | Verified (`test_security_hardening_checks`) |
| **Public API Exposure** | `/public/tickets/verify/{code}` returns only validity, event, venue, category, and status — zero email/phone and read-only | Verified (`test_03_to_17...`, `test_e2e_complete_real_world_flow`) |
| **Rate Limiting** | `slowapi` applied to `/auth/login` (`10/min`), `/auth/refresh` (`30/min`), `/public/tickets/verify` (`30/min`), `/scanner/*` (`120/min`) | Verified in routers |
| **Frontend Dependencies** | Upgraded `next` from `14.2.21` to `16.5.3` across all 3 apps | `npm audit` = 0 vulnerabilities |

---

## 2. Remaining Security Recommendations
- Ensure `APP_ENV=production` is set on Railway so `Strict-Transport-Security`, fail-closed webhook signature enforcement, and strict secret validation are active.
- Rotate `SEED_ADMIN_PASSWORD` immediately after initial seed in production.
- Configure `CORS_ORIGINS` strictly to the three production HTTPS Vercel domains (no wildcard `*`).
