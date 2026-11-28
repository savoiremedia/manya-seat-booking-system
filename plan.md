# Stall / Table Exhibition Booking — Plan

Stack: **Next.js 16.4.6 (App Router) + Tailwind 4 + TypeScript**, Supabase (Postgres + Auth + Storage).

> Note: `node_modules/next/dist/docs/` is generated on first `next dev` — read the relevant guides before writing route handlers / middleware.

---

## 1. User flow (state machine)

```
BLUE (available table)
  → click table → popup: package (1 / 2 / 3 tables) + exhibitor details → hold created (15 min)
WHITE (waiting — payment under review)
  → QR shown → user pays → uploads screenshot → "submitted"
  → admin reviews screenshot
GREEN (booked) → receipt page
  ↘ rejected → table back to BLUE
```

**Rule: table status is derived from bookings, never stored twice.**

Table colors:

| Color | State |
|---|---|
| Blue | Available |
| White | Waiting (hold / under review) |
| Green | Booked (admin approved) |

---

## 2. Database schema (Supabase Postgres)

| Table | Purpose |
|---|---|
| `event` | `id, slug, code, name, tagline, date, time, venue, city, upi, payee, status, stall_pricing jsonb` |
| `stalls` | `id, event_id, code (T1..T3, unique per event), row, label, price, size, zone, status, hold_expires_at` |
| `bookings` | `id, event_id, name, email, phone, firm_name, product, amount, status, screenshot_path, receipt_no, decision_note, reference, expires_at, …` |
| `booking_stalls` | junction `booking_id, stall_id, status` (mirrors the booking status) |

**Bundle pricing** lives on the event (`event.stall_pricing`) — the price is *per package*, not per table:

| Tables | Kalyan Exhibition | Regency Antillia Exhibition |
|---|---|---|
| 1 | ₹12,500 | ₹13,000 |
| 2 | ₹17,000 | ₹17,500 |
| 3 | ₹21,500 | ₹22,000 |

**Booking status enum:** `held → pending_review → approved | rejected | expired`

**SQL RPCs (service_role only, `SECURITY DEFINER`):**

1. `hold_stalls(p_event_slug, p_stall_codes[], p_name, p_email, p_phone, p_firm_name, p_product)` — row-locks every requested stall (`SELECT … FOR UPDATE`), rejects if any is not `available`, prices the booking from `event.stall_pricing` (falls back to Σ prices), holds for 15 minutes.
2. `admin_book_stalls(...)` — same, but creates an already-approved counter sale with a receipt number.
3. `expire_stale_holds()` — frees stalls whose hold ran out.
4. `submit_proof / approve_booking / reject_booking / delete_booking` + `free_stalls_on_booking_delete` trigger — the review workflow.

**RLS policies:** anon reads `event` + `stalls`; authenticated reads `bookings` + `booking_stalls`; every write goes through the RPCs; the service-role key stays server-side only.

---

## 3. API

**Public**

1. `POST /api/bookings` — create the hold (calls `hold_stalls`) with exhibitor name, firm, product, contact number and email.
2. `PATCH /api/bookings/[id]` — update details on a live hold.
3. `GET /api/bookings/[id]` — booking + event + stalls (status polling).
4. `DELETE /api/bookings/[id]` — release the hold early.
5. `POST /api/bookings/[id]/proof` — payment screenshot → `pending_review`.
6. `GET /api/lookup?q=` — find bookings by phone / email / reference.

**Admin**

7. `POST /api/admin/bookings` — counter sale (calls `admin_book_stalls`).
8. `PATCH /api/admin/bookings/[id]` — approve / reject with a note.
9. `GET /api/admin/bookings/[id]/proof` — short-lived signed URL for the screenshot.

---

## 4. Screenshots & payment

- Payment screenshot is compressed on-device (canvas → WebP, ≤1600 px) and uploaded to Supabase Storage.
- A single static UPI QR per event; the amount on screen is the package price for the tables selected.
- Admin opens the screenshot through a short-lived signed URL — never public.
- On approve the booking gets a receipt number (`KE-0001`) and the customer gets a receipt page at `/receipt/[id]` (printable).

---

## 5. Frontend screens

**Public**

1. `/` — event cards with free tables and package pricing.
2. `/events/[id]` — **stall map**: three large isometric table cards (`components/stall-glyph.tsx`), legend, package pricing; clicking an available table opens the booking popup (package selector 1/2/3 + table picker + exhibitor form).
3. `/booking/[id]` — UPI QR + amount + screenshot dropzone + the exhibitor details that were captured.
4. `/booking/[id]/status` — live status timeline.
5. `/receipt/[id]` — receipt view + print (shows exhibitor, firm, product, tables, amount).
6. `/lookup` — find bookings by phone / email / reference.

**Admin** (`/admin/*`, Supabase login)

7. `/admin` — review queue: screenshot beside the booking, exhibitor/firm/product details, approve / reject.
8. `/admin/seats` — live stall chart per event (3 table cards, colour-coded) + delete a booking.
9. `/admin/book` — counter sale: pick tables, package price, exhibitor form, issue the receipt.
10. `/admin/events` — event stats (tables, free tables, revenue, price range).
11. `/admin/users` — every booking, searchable by exhibitor / firm / product / phone.

**Shared components:** `StallGlyph` (isometric table SVG), `StallMap` (public floor plan), `StallGrid` (admin chart), `StallLegend`.

---

## 6. Lead gate, socials, navigation & payment QR

**Lead gate (`/welcome`)**

- `proxy.ts` (Next 16 proxy) redirects every public route to `/welcome` until the browser holds the `manya_lead` cookie — the site markup (and the RSC payload) is never sent to a gated visitor. API, `/admin` and static files are excluded from the matcher.
- `components/lead-gate.tsx` — full-screen form (name, phone, Instagram). One column, labels above the inputs, inline errors on submit, values preserved on failure, `POST /api/leads` saves the row in `visitor_leads` and sets the httpOnly cookie (6 months). The original destination travels in `?from=` and the visitor is returned there after submitting.
- The `(site)` layout repeats the cookie check as a second line of defence.

**Public chrome**

- Hero carries the social row (Instagram, WhatsApp, Facebook, Mail) — brand glyphs in `components/brand-icons.tsx` (Lucide dropped its brand icons).
- Navbar is a 3-column grid: first event on the left, logo centred, second event + **My Booking** on the right; below `md` it collapses to a hamburger drawer with both events and My Booking.
- Every event card has a **Get directions** button that opens Google Maps with `venue, city` as the destination.

**Per-event payment QR**

- `event.qr_image_path` + the public `payment_qr` bucket. The admin header carries a **Change QR** button (`components/admin-qr-dialog.tsx`) that opens a per-event picker: upload (compressed on-device, ≤2 MB), preview, or remove.
- `GET/POST/DELETE /api/admin/qr` (admin session required) stores the file in Supabase Storage and points the event at it.
- `/booking/[id]` shows the uploaded QR when there is one and falls back to the generated UPI QR otherwise.

---

## 7. Migrations

| File | Scope |
|---|---|
| `0008_stalls.sql` | clean slate, `event.stall_pricing`, `bookings.firm_name/product`, bundle-priced RPCs, seed the two exhibition events with T1..T3 |
| `0009_rename_stalls.sql` | `seats → stalls`, `booking_seats → booking_stalls`, `seat_id → stall_id`, RPC rename, `stalls.size` / `stalls.zone` |
| `0010_drop_seat_rpcs.sql` | drop the leftover 5-argument seat-named RPC overloads |
| `0011_visitor_gate_and_qr.sql` | `visitor_leads` table, `event.qr_image_path`, public `payment_qr` bucket |

Helper scripts: `npm run db:stalls`, `npm run db:rename-stalls`, `npm run db:migrate <file.sql>`, `npm run db:verify`, `npm run db:reset`, `npm run smoke`.
