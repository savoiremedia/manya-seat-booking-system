# Ticket Booking System — Plan

Stack: **Next.js 16.4.6 (App Router) + Tailwind 4 + TypeScript**, Supabase (Postgres + Auth + Storage), Resend for email.

> Note: `node_modules/next/dist/docs/` is generated on first `next dev` — read the relevant guides before writing route handlers / middleware.

---

## 1. User flow (state machine)

```
WHITE (available)
  → click seat → fill name/email/phone → hold created
GRAY (pending, 15-min hold)
  → QR shown → user pays → uploads screenshot → "submitted"
  → admin reviews screenshot
GREEN (booked) → receipt page + email sent
  ↘ rejected → seat back to WHITE, user notified by email
```

**Rule: seat status is derived from bookings, never stored twice.**

Seat colors:

| Color | State |
|---|---|
| White | Unbooked |
| Gray | Waiting (hold / under review) |
| Green | Booked (admin approved) |

---

## 2. Database schema (Supabase Postgres)

| Table | Purpose |
|---|---|
| `events` | 2 rows: name, venue, date, description, `qr_image_url`, `upi_id`, `status` |
| `seats` | `id, event_id, label (A1), row, col, price (each seat differs), x/y for map layout` |
| `bookings` | `id, seat_id, event_id, name, email, phone, amount, status, screenshot_url, receipt_no, hold_expires_at, verified_by, created_at` |
| `profiles` | `user_id, role ('admin'\|'user')` for admin gating |
| `booking_seq` | per-event counter for receipt numbers (`TKT-EV1-0001`) |

**Booking status enum:** `held → pending_review → approved | rejected | expired`

**Two SQL RPCs (the only backend logic that matters):**

1. `hold_seat(seat_id, name, email, phone)` — `SECURITY DEFINER`, row-lock (`SELECT ... FOR UPDATE`), rejects if an active booking exists, sets `hold_expires_at = now() + 15 min`.
2. `expire_holds()` — run by `pg_cron` every minute (or lazily on seat-map read) to return stale gray seats to white.

**RLS policies:**

- anon can `SELECT` events / seats / booking status only
- only the `hold_seat` RPC inserts bookings
- user can update **their own** booking's screenshot/status while held
- only `role='admin'` approves/rejects
- service-role key stays server-side only

---

## 3. API count — 9 route handlers + 2 RPCs

Server components read Supabase directly, so most reads need no API.

**Public (5)**

1. `POST /api/bookings` — create hold (calls `hold_seat`)
2. `POST /api/bookings/[id]/screenshot` — validate + save screenshot URL, move `held → pending_review`
3. `GET /api/bookings/[id]` — status polling / realtime payload
4. `GET /api/bookings/lookup?email=` — "my bookings"
5. `GET /api/receipt/[id]` — receipt JSON (+ optional PDF render)

**Admin (4)** — behind Supabase Auth middleware

6. `GET /api/admin/bookings?status=pending_review` — review queue
7. `POST /api/admin/bookings/[id]/approve` — sets approved, generates `receipt_no`, **triggers email**
8. `POST /api/admin/bookings/[id]/reject` — with reason, frees seat
9. `POST /api/admin/events/[id]/qr` — upload/change the payment QR

Plus: `middleware.ts` (auth + `/admin` guard) and the 2 SQL RPCs. **Total ≈ 11 backend endpoints.**

---

## 4. Screenshot handling

- **Private** Supabase Storage bucket: `payment-screenshots/{event_id}/{booking_id}.webp`
- Upload from client with the user's session (RLS restricts to own booking) → one fewer API, no server temp files
- Client-side downscale to max 1600px via canvas + JPEG/WebP (~200–400 KB instead of 5 MB phone photos); validate MIME type + 5 MB limit
- **Admin views via short-lived signed URL** (10 min) — never public
- Original kept as audit proof; deleted only if booking is rejected/expired after 24 h (cron cleanup)
- Payment QR lives in `payment-qr/` bucket, admin-uploadable per event

**Payment QR decision (recommended):** a single static UPI QR for both events; the seat price is displayed as the amount, user types it into their UPI app. Simplest, works with any UPI app.

**Email:** Resend, sent server-side from the approve handler — HTML receipt template (event, seat, amount, receipt no, timestamp, admin verifier). User can also view/print the same receipt at `/receipt/[id]` (token-protected, print-to-PDF).

**Admin accounts decision (recommended):** single admin now via Supabase email+password; the `role` column already allows more reviewers later.

---

## 5. Frontend screens (build first)

**Public**

1. `/` — 2 event cards + "How it works" (pay → upload → verify → receipt)
2. `/events/[id]` — **seat map** (SVG/grid component, price on hover, legend White/Gray/Green, sold seats disabled) + seat detail drawer
3. `/booking/[id]` — confirmation: hold countdown timer, UPI QR + UPI ID + amount, name/email/phone (editable until submit), screenshot dropzone, submit
4. `/booking/[id]/status` — live status (Supabase Realtime on the booking row: pending → approved/rejected), poll fallback
5. `/receipt/[id]` — receipt view + print
6. `/lookup` — find bookings by email

**Admin** (`/admin/*`, Supabase login)

7. `/admin/login`
8. `/admin` — pending queue: card list, big screenshot viewer side-by-side, Approve / Reject with reason
9. `/admin/seats` — per-event seat grid, stats (sold/pending/revenue), manual override
10. `/admin/events` — edit event, upload QR, prices

**Shared components:** `SeatMap` (reads layout from `seats` table), `StatusBadge`, `CountdownTimer`, `Legend`.

---

## 6. Build order

| Phase | Scope |
|---|---|
| **1 – Frontend shell** | Static seat layout JSON, all 10 screens with mock data, seat map + color states, Tailwind design |
| **2 – Supabase core** | Tables, RLS, `hold_seat` + `expire_holds`, seed 2 events with per-seat prices |
| **3 – Booking flow** | APIs 1–5 wired, screenshot upload, status page with Realtime |
| **4 – Admin** | Auth/middleware, review queue, approve/reject |
| **5 – Receipt + email** | Receipt page, Resend template, send on approve |
| **6 – Hardening** | pg_cron hold expiry, storage cleanup, rate limits, E2E test of the full loop |
