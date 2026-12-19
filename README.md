# Marlin Cay — Event Ticketing & QR Entry Management Platform

Production-ready monorepo platform for concierge-assisted event ticketing, manual booking management, individual encrypted QR ticket generation, branded admission PDFs, WhatsApp/Email delivery, and real-time mobile QR gate scanning.

## Business Workflow (Version 1 — No Public Online Checkout)

1. Customers visit the **Public Customer Website** (`frontend/website`) to browse the event, pricing tiers, benefits, live availability, venue map, and FAQs.
2. Customers contact the organizer directly via **Call (`tel:`)** or **WhatsApp (`wa.me` prefilled message)**.
3. Authorized staff confirm the reservation and create a **Manual Booking** in the **Admin Dashboard** (`frontend/admin`).
4. The backend locks inventory inside a PostgreSQL transaction, records payment status (`paid`, `partially_paid`, `pending`, `complimentary`), and generates **one unique cryptographically random QR ticket per guest**.
5. Admin downloads individual/combined PDFs or ZIPs and dispatches tickets via **WhatsApp Business Cloud API** or **Email (Resend / SMTP)**.
6. Customers can check pass authenticity on the **Public Ticket Verification** page (`/verify`) without exposing PII or consuming the pass.
7. At the venue, **Entry Staff** use the **Mobile QR Scanner PWA** (`frontend/scanner`) to validate and atomically check in guests.

---

## Monorepo Architecture

```text
/backend
  /alembic              # PostgreSQL schema migrations
  /app
    /api/v1             # Modular FastAPI routers (auth, events, bookings, scanner, notifications, reports)
    /core               # Settings, Argon2/JWT/Fernet crypto, SQLAlchemy, logging, rate limiter
    /middleware         # Auth & RBAC permission dependencies
    /models             # Normalized SQLAlchemy 2.0 ORM models (16 tables + association)
    /schemas            # Pydantic v2 request/response schemas
    /services           # Transactional booking, PDF/QR generation, WhatsApp/Email, atomic scanner, audit, seed
  /tests                # Pytest integration & concurrency suite
/frontend
  /website              # Public Customer Website + Public Verification (Next.js, port 3000)
  /admin                # Admin Management Dashboard (Next.js, port 3001)
  /scanner              # Mobile-first QR Gate Scanner PWA (Next.js, port 3002)
/database
  schema.sql            # PostgreSQL 16 DDL snapshot
/docs
  API.md
  DATABASE.md
  DEPLOYMENT.md
  ADMIN_GUIDE.md
  SCANNER_GUIDE.md
  TESTING_REPORT.md
```

---

## Quick Start (Local Development)

### 1. Environment Configuration
Copy `.env.example` to `backend/.env` and configure secrets (`JWT_SECRET_KEY`, `QR_ENCRYPTION_KEY`, `DATABASE_URL`, and optional WhatsApp/Email provider keys).

### 2. Backend & PostgreSQL
```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
python -m app.cli_seed
uvicorn app.main:app --reload --port 8000
```
API docs are available at `http://localhost:8000/docs`.

### 3. Frontends (Three Independent Next.js Apps)
```bash
# Public Website (http://localhost:3000)
cd frontend/website && npm install && npm run dev

# Admin Dashboard (http://localhost:3001)
cd frontend/admin && npm install && npm run dev

# Mobile QR Scanner PWA (http://localhost:3002)
cd frontend/scanner && npm install && npm run dev
```

### 4. Default Seeded Super Admin (Development)
Configured via `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` in `backend/.env` (default in `.env.example`: `admin@marlincay.example.com` / `ChangeMe!2026`). Change immediately in production.
