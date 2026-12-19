# Deployment Guide (Railway + Vercel)

## 1. PostgreSQL & Backend on Railway

1. Create a new **Railway Project** and provision a **PostgreSQL 16** service.
2. Add a service from the repository pointing Root Directory to `/backend` (uses `backend/Dockerfile` and `backend/railway.json`).
3. Set the following **Required Environment Variables** in Railway:
   - `APP_ENV=production`
   - `DEBUG=false`
   - `DATABASE_URL` (connect to Railway Postgres; ensure driver prefix is `postgresql+psycopg://...`)
   - `JWT_SECRET_KEY` (generate 48+ byte random secret: `python -c "import secrets; print(secrets.token_urlsafe(48))"`)
   - `QR_ENCRYPTION_KEY` (generate Fernet key: `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`)
   - `CORS_ORIGINS` (comma-separated origins of your 3 Vercel domains, e.g. `https://events.yourdomain.com,https://admin.yourdomain.com,https://scanner.yourdomain.com`)
   - `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME` (used by `python -m app.cli_seed` to bootstrap the initial Super Admin)
4. **Startup Command**: `backend/railway.json` automatically runs:
   ```sh
   alembic upgrade head && python -m app.cli_seed && uvicorn app.main:app --host 0.0.0.0 --port $PORT
   ```
5. Verify deployment health at `https://<your-backend-domain>/health`.

---

## 2. Three Frontends on Vercel

Deploy three separate Vercel projects from the same monorepo:

| App | Root Directory | Env Vars | Suggested Domain |
| :--- | :--- | :--- | :--- |
| Public Website | `frontend/website` | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_BACKEND_URL` | `events.yourdomain.com` |
| Admin Dashboard | `frontend/admin` | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_BACKEND_URL` | `admin.yourdomain.com` |
| QR Scanner PWA | `frontend/scanner` | `NEXT_PUBLIC_API_URL` | `scanner.yourdomain.com` |

> **Important for Mobile QR Scanner**: Modern iOS Safari and Android Chrome require **HTTPS** to access the device camera (`navigator.mediaDevices.getUserMedia`). Vercel provides automatic HTTPS on custom domains and `*.vercel.app` URLs.

---

## 3. WhatsApp Business Cloud API Configuration

1. Create a Meta App with the **WhatsApp** product enabled.
2. Obtain your **Phone Number ID** and a permanent **System User Access Token** with `whatsapp_business_messaging` permission.
3. Configure in backend environment variables:
   - `WHATSAPP_API_VERSION=v21.0`
   - `WHATSAPP_PHONE_NUMBER_ID=<your-phone-number-id>`
   - `WHATSAPP_ACCESS_TOKEN=<your-system-user-token>`
   - `WHATSAPP_WEBHOOK_VERIFY_TOKEN=<random-secret>`
4. Point Meta's WhatsApp webhook URL to:
   `https://<your-backend-domain>/api/v1/notifications/webhooks/whatsapp`
   This updates `notification_logs.status` from `sent` to `delivered` when Meta confirms delivery.

---

## 4. Email Configuration (Resend or SMTP)

### Option A: Resend
- `EMAIL_PROVIDER=resend`
- `RESEND_API_KEY=re_...`
- `EMAIL_FROM_ADDRESS=tickets@yourdomain.com`
- `EMAIL_FROM_NAME=Marlin Cay Events`

### Option B: SMTP
- `EMAIL_PROVIDER=smtp`
- `SMTP_HOST=smtp.yourprovider.com`
- `SMTP_PORT=587`
- `SMTP_USERNAME=...`
- `SMTP_PASSWORD=...`
- `SMTP_USE_TLS=true`
