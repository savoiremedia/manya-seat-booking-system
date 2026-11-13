/* 0003_admin_features — admin-side changes.
   - email becomes optional on bookings (phone stays required)
   - index on phone for lookup-by-phone
   Applied by scripts/migrate.mjs over SUPABASE_TRANSACTION_URL. */

/* ── 1. email optional, phone required ──────────────────────────────── */
alter table bookings alter column email drop not null;
alter table bookings alter column phone set not null;

/* ── 2. index for phone lookup ──────────────────────────────────────── */
create index if not exists bookings_phone_idx on bookings(phone);
