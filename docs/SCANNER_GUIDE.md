# Entry Staff Scanner Guide — Marlin Cay Gate Scanner PWA

## 1. Before Doors Open
1. Open the Scanner PWA URL on your Android or iOS smartphone (must be **HTTPS** or `localhost`).
2. Add to Home Screen if desired for full-screen PWA mode.
3. Sign in with your **Entry Staff** credentials.
4. Select the active **Event** and your assigned **Gate** (e.g. `Main Gate`, `VIP Gate`).
5. Tap **Enable Camera Scanner** and grant browser camera permissions.

## 2. Scanning Passes at the Gate
Hold the guest's phone or printed PDF ticket 15–25 cm from the rear camera inside the scan box.

- **GREEN SCREEN — `VALID TICKET`**:
  - Entry is authorized and recorded in PostgreSQL.
  - Verify attendee name and ticket category (`VIP`, `Regular`, etc.), then tap **Scan Next Guest**.
- **RED SCREEN — `ALREADY SCANNED`**:
  - Pass was previously checked in. Screen shows the exact previous check-in timestamp and operator name. Deny duplicate entry and escalate to Gate Supervisor if needed.
- **RED SCREEN — `INVALID OR CANCELLED`**:
  - Ticket is unrecognized, cancelled, refunded, or belongs to a different event. Do not admit.

## 3. Damaged Screen Fallback
If a guest's cracked screen prevents camera focus, tap **Manual QR Token Fallback** and validate the pass token directly, or ask the Booking Desk to verify the Ticket ID and reissue a fresh PDF pass.
