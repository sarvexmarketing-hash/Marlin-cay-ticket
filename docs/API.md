# API Reference — Marlin Cay Ticketing Platform

Base prefix: `/api/v1` (Interactive OpenAPI docs at `/docs` and `/redoc`).

## Authentication & RBAC (`/api/v1/auth`)
- `POST /auth/login` — Authenticate with email/password (Argon2); returns short-lived JWT access token (15m) and rotating refresh token (7d). Rate-limited (`10/minute`).
- `POST /auth/refresh` — Rotate refresh token; detects reuse and revokes token family.
- `POST /auth/logout` — Revoke refresh token(s).
- `GET /auth/me` — Current user profile and resolved permissions.
- `GET /auth/roles` — List roles (`super_admin`, `event_manager`, `booking_manager`, `entry_staff`).
- `GET /auth/users`, `POST /auth/users`, `PATCH /auth/users/{user_id}` — Staff account management (`users:read` / `users:write`).

## Public Endpoints (No Auth Required)
- `GET /public/events/active` — Active published (or `issuance_closed`) event with active categories, announcements, highlights, FAQs, and gallery.
- `GET /public/events/{slug}` — Published event lookup by slug.
- `GET /public/tickets/verify/{ticket_code}` — Rate-limited (`30/minute`) authenticity check returning ONLY safe metadata (`valid`, `ticket_code`, `event_name`, `event_date`, `venue_name`, `ticket_category`, `status`, `message`). Never exposes PII and never marks tickets used.

## Events & Ticket Categories
- `GET /events`, `POST /events`, `GET /events/{id}`, `PATCH /events/{id}`
- `POST /events/{id}/publish`, `/unpublish`, `/close-issuance`, `/archive`
- `POST /events/{id}/upload-image`, `DELETE /events/{id}/images/{image_id}` (validates MIME + magic bytes)
- `POST /events/{id}/announcements`, `PATCH /events/{id}/announcements/{ann_id}`, `DELETE /events/{id}/announcements/{ann_id}`
- `GET /events/{id}/categories`, `POST /events/{id}/categories`, `PATCH /categories/{id}`, `DELETE /categories/{id}`

## Manual Bookings, Payments & Tickets
- `GET /bookings`, `POST /bookings`, `GET /bookings/{id}`, `PATCH /bookings/{id}`
  - Locks `ticket_categories` with `SELECT ... FOR UPDATE` before issuing individual QR tickets.
- `POST /bookings/{id}/confirm` — Confirm a pending booking and generate 1 unique QR ticket per seat.
- `POST /bookings/{id}/payments` — Record partial or full payment; auto-promotes `partially_paid` -> `paid` when `paid_amount >= final_amount`.
- `POST /bookings/{id}/cancel` — Cancels booking, invalidates unused active tickets, and restores category inventory.
- `POST /bookings/{id}/refund` — Records refund payment and optionally invalidates tickets.
- `GET /bookings/{id}/pdf` — Download multi-page combined booking PDF.
- `GET /bookings/{id}/zip` — Download ZIP archive containing combined PDF + individual ticket PDFs.
- `GET /tickets`, `GET /tickets/{id}/pdf`, `GET /tickets/{id}/qr` (PNG), `POST /tickets/{id}/reissue` (rotates QR token).

## QR Scanner & Live Entry
- `GET /scanner/events` — Events available for entry staff.
- `POST /scanner/validate` — Non-consuming QR validation preview.
- `POST /scanner/check-in` — Atomic conditional update (`UPDATE tickets SET status='used' WHERE id=:id AND status='active'`) returning `VALID_TICKET`, `ALREADY_SCANNED`, or `INVALID_TICKET`, plus WebSocket broadcast.
- `GET /scanner/history` — Recent gate check-ins.
- `GET /scanner/live-stats/{event_id}` — Issued, checked-in, remaining, category breakdown, operator stats, latest check-ins.
- `GET /scanner/export-logs/{event_id}` — CSV download of check-in logs.
- `GET /scanners`, `POST /scanners`, `PATCH /scanners/{id}` — Scanner device registry.
- `WS /api/v1/ws/events/{event_id}/entry` — Real-time WebSocket stream for Live Entry dashboard.

## Notifications (WhatsApp & Email)
- `GET /notifications` — Filterable delivery logs (`pending`, `sent`, `delivered`, `failed`).
- `POST /notifications/whatsapp` — Sends PDF/summary via WhatsApp Business Cloud API (honestly logs `failed` if credentials are missing).
- `POST /notifications/email` — Sends email with PDF pass attachment via Resend or SMTP.
- `POST /notifications/{log_id}/resend` — Retry failed notifications.
- `GET / POST /notifications/webhooks/whatsapp` — Webhook for real provider delivery receipts.

## Reports & Audit
- `GET /reports/overview` — KPIs, category utilization, and 14-day revenue/booking trends.
- `GET /reports/export/bookings` — CSV export of bookings.
- `GET /audit-logs` — Immutable admin audit trail.
