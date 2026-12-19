# Remaining Blockers & Pre-Go-Live Actions

This document lists only genuine external, environmental, or operational prerequisites outside the repository that must be completed before opening ticket sales to live customers.

---

## 1. External Provider Credentials (Medium / Operational Blocker for Messaging)
- **WhatsApp Business Cloud API:** `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, and `WHATSAPP_APP_SECRET` are unset in `.env.example` / local dev `.env`. Until configured with live Meta Business credentials and approved templates, WhatsApp dispatches intentionally log `status="failed"` with an explicit configuration error.
- **Email Provider (Resend or SMTP):** `RESEND_API_KEY` or `SMTP_*` credentials are unset. Until configured, email dispatches log `status="failed"` rather than faking delivery.

## 2. Physical Mobile Device UAT Over HTTPS (Medium / Event-Day Verification)
- **Android Chrome & iPhone Safari Camera Test:** Camera permissions (`getUserMedia` rear camera autofocus on printed & phone-screen QR passes) and iOS/Android PWA "Add to Home Screen" installation require a physical smartphone accessing the deployed HTTPS Vercel URL. This could not be physically executed in the local macOS build environment.

## 3. Infrastructure Provisioning (Deployment Prerequisite)
- **Persistent Media Storage on Railway:** Uploaded banners and gallery photos currently write to `UPLOAD_DIR=uploads`. When deploying to Railway, mount a persistent volume at `/app/uploads` so uploaded assets persist across container restarts/redeploys.
- **Production Secrets & Domain DNS:** Provision live Railway PostgreSQL, Railway backend, and the three Vercel HTTPS custom domains before switching DNS live.
- **React 19 Future Upgrade (Low):** All three Next.js 16.5.3 apps run cleanly on React 18.3.1 with zero npm audit vulnerabilities; plan a routine upgrade to React 19 before adopting Next.js 17.
