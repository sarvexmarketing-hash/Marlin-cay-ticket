# Admin User Guide — Marlin Cay Operations Console

## 1. Roles & Permissions
- **Super Admin**: Full access including staff account creation, events, manual bookings, payments, reports, and audit logs.
- **Event Manager**: Create/edit events, upload banners/gallery, configure ticket categories, publish/close issuance, manage scanners, and view live entry stats.
- **Booking Manager**: Create manual bookings, record partial/full payments, confirm pending bookings, issue/reissue QR tickets, download PDFs/ZIPs, cancel/refund bookings, and send WhatsApp/Email tickets.
- **Entry Staff**: Restricted to the Mobile QR Scanner PWA and gate history.

## 2. Managing Events & Ticket Categories
1. Navigate to **Events & Passes**.
2. Edit event details, venue address, Google Maps URL/embed URL, and organizer Call/WhatsApp contact details.
3. Upload a hero **Banner Image** and **Gallery Photos**.
4. Configure **Ticket Categories** (e.g. Early Bird, Regular, VIP, Couple, Premium, Corporate, Complimentary) with prices and allocated quantities.
5. Click **Publish** when ready for customers to view on the public website. Use **Close Issuance** before doors close or **Archive** after the event concludes.

## 3. Manual Booking Workflow
When a customer calls or messages via WhatsApp:
1. Open **Manual Bookings** -> **Create Manual Booking**.
2. Enter customer name, mobile number, and optional email/city.
3. Select the event, ticket category, and quantity.
4. Set discount (if any), payment method (`Cash`, `UPI`, `Bank Transfer`, `Other`), and payment status (`Paid`, `Partially Paid`, `Pending`, or `Complimentary`).
5. Click **Create Booking**. When confirmed, the system atomically locks inventory and generates **one unique QR-coded pass per ticket**.
6. In the booking detail drawer:
   - Download **Combined PDF**, individual ticket PDFs, or **ZIP** archive.
   - Click **Send WhatsApp** or **Send Email** to dispatch tickets directly.
   - Record follow-up balance payments using **Record Payment** (automatically updates status from `Partially Paid` to `Paid`).
   - Use **Reissue QR** on an active ticket to rotate its QR token if a pass was compromised or lost.
   - Use **Cancel** or **Refund** to invalidate unused passes and restore remaining inventory.

## 4. Live Entry Monitoring
Open **Live Entry** on event day to monitor real-time check-ins via WebSocket + auto-polling, track category/gate throughput, and export attendance CSVs.
