# Deployment Checklist — Marlin Cay Platform

## 1. Pre-Deployment Secrets & Keys
- [ ] Generate `JWT_SECRET_KEY` (48+ random bytes): `python -c "import secrets; print(secrets.token_urlsafe(48))"`
- [ ] Generate `QR_ENCRYPTION_KEY`: `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`
- [ ] Set `APP_ENV=production` and `DEBUG=false`
- [ ] Set strong `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` (rotate password after first login)

## 2. Railway (PostgreSQL + FastAPI Backend)
- [ ] Provision Railway PostgreSQL 16 service and enable automated daily backups / point-in-time recovery.
- [ ] Deploy `/backend` using `backend/Dockerfile` and `backend/railway.json`.
- [ ] Attach a persistent Railway Volume mounted at `/app/uploads` (so uploaded event banners and gallery photos survive redeploys).
- [ ] Configure `DATABASE_URL` with `postgresql+psycopg://...` prefix.
- [ ] Configure `CORS_ORIGINS` with exact HTTPS origins of the 3 Vercel apps (`https://events.yourdomain.com,https://admin.yourdomain.com,https://scanner.yourdomain.com`).
- [ ] Verify `alembic upgrade head && python -m app.cli_seed` succeeds in deploy logs and `GET /health` returns `200 OK`.

## 3. Vercel (Three Frontend Apps)
- [ ] Deploy `frontend/website` with `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_BACKEND_URL`.
- [ ] Deploy `frontend/admin` with `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_BACKEND_URL`.
- [ ] Deploy `frontend/scanner` with `NEXT_PUBLIC_API_URL`.
- [ ] Verify custom domains have valid TLS/HTTPS certificates (mandatory for Scanner camera access on iOS/Android).

## 4. External Integrations (WhatsApp & Email)
- [ ] Configure `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, and `WHATSAPP_APP_SECRET`.
- [ ] Register Meta WhatsApp webhook pointing to `https://<backend-domain>/api/v1/notifications/webhooks/whatsapp`.
- [ ] Configure `EMAIL_PROVIDER=resend` (`RESEND_API_KEY`) or `EMAIL_PROVIDER=smtp` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`).
- [ ] Send one test booking ticket via WhatsApp and Email from Admin Dashboard and verify delivery status transitions to `sent` / `delivered`.

## 5. Pre-Event Operational Readiness
- [ ] Create dedicated `booking_manager` and `entry_staff` accounts (do not share Super Admin credentials at gates).
- [ ] Publish live event and verify public site shows accurate prices, inventory, phone, WhatsApp, and Google Maps pin.
- [ ] Test QR Scanner PWA on physical Android Chrome and iPhone Safari over HTTPS with a test ticket, then verify duplicate scan rejection and live entry count update.
