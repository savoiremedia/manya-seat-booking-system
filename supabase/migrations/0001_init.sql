/* 0001_init — UUID schema, RLS, RPCs, seed data for the seat-booking backend.
   Idempotent: drops and recreates the three tables (empty DB is expected),
   then (re)applies indexes, RLS, RPCs and seed.
   Applied by scripts/migrate.mjs over SUPABASE_TRANSACTION_URL. */

/* ── 1. Recreate tables with UUID primary keys ───────────────────────── */
drop table if exists bookings cascade;
drop table if exists seats cascade;
drop table if exists event cascade;

create table event (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  code text not null,
  name text not null,
  tagline text,
  date text,
  time text,
  venue text,
  city text,
  upi text,
  payee text,
  status text not null default 'on_sale'
);

create table seats (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references event(id) on delete cascade,
  code text unique not null,
  row text not null,
  label text not null,
  price integer not null,
  status text not null default 'available'
    check (status in ('available', 'held', 'booked')),
  hold_expires_at timestamptz
);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references event(id) on delete cascade,
  seat_id uuid not null references seats(id) on delete cascade,
  name text not null,
  email text not null,
  phone text not null,
  amount integer not null,
  status text not null default 'held'
    check (status in ('held', 'pending_review', 'approved', 'rejected', 'expired')),
  reference text unique not null
    default 'BK-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  submitted_at timestamptz,
  decided_at timestamptz,
  email_sent_at timestamptz,
  screenshot_path text,
  receipt_no text,
  decision_note text
);

/* ── 2. Indexes ─────────────────────────────────────────────────────── */
create index if not exists seats_event_idx on seats(event_id);
create index if not exists bookings_event_idx on bookings(event_id);
create index if not exists bookings_seat_idx on bookings(seat_id);
create index if not exists bookings_email_idx on bookings(lower(email));
create index if not exists bookings_status_idx on bookings(status);
/* one active booking per seat (held / under review / booked) */
create unique index if not exists bookings_active_seat on bookings(seat_id)
  where status in ('held', 'pending_review', 'approved');

/* ── 3. RLS: anon/authenticated read catalog; authenticated reads bookings;
   all writes go through service_role SECURITY DEFINER RPCs ───────────── */
alter table event enable row level security;
alter table seats enable row level security;
alter table bookings enable row level security;

drop policy if exists catalog_read on event;
create policy catalog_read on event
  for select to anon, authenticated using (true);

drop policy if exists seats_read on seats;
create policy seats_read on seats
  for select to anon, authenticated using (true);

drop policy if exists bookings_read on bookings;
create policy bookings_read on bookings
  for select to authenticated using (true);

grant select on table event, seats to anon, authenticated;
grant select on table bookings to authenticated;

/* ── 4. RPCs (SECURITY DEFINER — service_role only) ─────────────────── */

/* Sweep holds whose 15 minutes ran out; frees their seats. */
create or replace function expire_stale_holds() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with x as (
    update bookings set status = 'expired'
     where status = 'held' and expires_at is not null and expires_at < now()
    returning id
  ) select count(*) into n from x;

  update seats s
     set status = 'available', hold_expires_at = null
    where s.status = 'held'
      and not exists (
        select 1 from bookings b
         where b.seat_id = s.id
           and b.status in ('held', 'pending_review', 'approved')
      );
  return n;
end $$;

/* Atomically take a seat: sweep → lock → verify → insert hold. */
create or replace function hold_seat(
  p_event_slug text, p_seat_code text,
  p_name text, p_email text, p_phone text
) returns bookings
language plpgsql security definer set search_path = public as $$
declare
  v_seat    seats%rowtype;
  v_booking bookings%rowtype;
  v_ref     text;
  v_try     integer := 0;
begin
  perform expire_stale_holds();

  select * into v_seat from seats
   where code = p_seat_code
     and event_id = (select id from event where slug = p_event_slug)
   for update;
  if not found then
    raise exception 'seat_not_found';
  end if;

  if exists (
    select 1 from bookings
     where seat_id = v_seat.id
       and status in ('held', 'pending_review', 'approved')
  ) then
    raise exception 'seat_unavailable';
  end if;

  loop
    v_try := v_try + 1;
    v_ref := 'BK-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from bookings where reference = v_ref);
    if v_try > 10 then raise exception 'reference_generation_failed'; end if;
  end loop;

  insert into bookings (event_id, seat_id, name, email, phone, amount,
                        status, created_at, expires_at, reference)
  values (v_seat.event_id, v_seat.id, p_name, p_email, p_phone, v_seat.price,
          'held', now(), now() + interval '15 minutes', v_ref)
  returning * into v_booking;

  update seats set status = 'held', hold_expires_at = v_booking.expires_at
   where id = v_seat.id;

  return v_booking;
end $$;

/* Payment screenshot uploaded → queue for admin review. */
create or replace function submit_proof(p_reference text, p_path text)
returns bookings
language plpgsql security definer set search_path = public as $$
declare v_booking bookings%rowtype;
begin
  update bookings
     set status = 'pending_review', submitted_at = now(), screenshot_path = p_path
   where reference = p_reference and status = 'held'
   returning * into v_booking;
  if not found then
    raise exception 'booking_not_held';
  end if;
  -- grey seat with no countdown = under review
  update seats set hold_expires_at = null where id = v_booking.seat_id;
  return v_booking;
end $$;

/* Approve (issue receipt). */
create or replace function approve_booking(p_reference text)
returns bookings
language plpgsql security definer set search_path = public as $$
declare
  v_booking bookings%rowtype;
  v_code    text;
  v_seq     bigint;
begin
  select * into v_booking from bookings
   where reference = p_reference for update;
  if not found then raise exception 'booking_not_found'; end if;
  if v_booking.status not in ('held', 'pending_review') then
    raise exception 'booking_not_pending';
  end if;

  select code into v_code from event where id = v_booking.event_id for update;

  select coalesce(max(nullif(regexp_replace(receipt_no, '^[A-Z]+-', ''), '')::bigint), 0) + 1
    into v_seq
    from bookings
   where receipt_no like v_code || '-%';

  update bookings
     set status = 'approved', decided_at = now(),
         receipt_no = v_code || '-' || lpad(v_seq::text, 4, '0')
   where id = v_booking.id
   returning * into v_booking;

  update seats set status = 'booked', hold_expires_at = null
   where id = v_booking.seat_id;

  return v_booking;
end $$;

/* Reject → frees the seat. */
create or replace function reject_booking(p_reference text)
returns bookings
language plpgsql security definer set search_path = public as $$
declare v_booking bookings%rowtype;
begin
  update bookings
     set status = 'rejected', decided_at = now()
   where reference = p_reference and status in ('held', 'pending_review')
   returning * into v_booking;
  if not found then raise exception 'booking_not_pending'; end if;
  update seats set status = 'available', hold_expires_at = null
   where id = v_booking.seat_id;
  return v_booking;
end $$;

revoke all on function expire_stale_holds()    from public, anon, authenticated;
revoke all on function hold_seat(text, text, text, text, text) from public, anon, authenticated;
revoke all on function submit_proof(text, text) from public, anon, authenticated;
revoke all on function approve_booking(text)   from public, anon, authenticated;
revoke all on function reject_booking(text)    from public, anon, authenticated;
grant execute on function expire_stale_holds()    to service_role;
grant execute on function hold_seat(text, text, text, text, text) to service_role;
grant execute on function submit_proof(text, text) to service_role;
grant execute on function approve_booking(text)   to service_role;
grant execute on function reject_booking(text)    to service_role;

/* ── 5. Seed: two events, 100 seats ─────────────────────────────────── */
insert into event (slug, name, code, tagline, date, time, venue, city, upi, payee, status)
values
  ('jazz-night', 'Jazz Under the Dome', 'JZ',
   'Trio set, two intervals, one very good bar.',
   'Fri 12 Dec 2026', '8:00 PM', 'The Dome, Sector 29', 'Gurugram',
   'seatbooking@upi', 'Seat Booking Event By Manya', 'on_sale'),
  ('founders-summit', 'Founders Summit 2026', 'FS',
   'Six talks, a demo floor, and the after-party.',
   'Sat 09 Jan 2027', '10:00 AM', 'Hall B, Trade Centre', 'Mumbai',
   'seatbooking@upi', 'Seat Booking Event By Manya', 'on_sale')
on conflict (slug) do update set
  name = excluded.name, code = excluded.code, tagline = excluded.tagline,
  date = excluded.date, time = excluded.time, venue = excluded.venue,
  city = excluded.city, upi = excluded.upi, payee = excluded.payee;

/* Jazz: rows A–E × 8 cols, row base + col×20 + centre (cols 4–5) premium 50 */
insert into seats (event_id, code, "row", label, price, status)
select e.id, e.code || '-' || v.rn || g.n, v.rn, v.rn || g.n,
       v.base + g.n * 20 + case when abs(g.n - 4.5) < 1.5 then 50 else 0 end,
       'available'
from event e
cross join (values ('A',1400),('B',1200),('C',1000),('D',850),('E',700)) as v(rn, base)
cross join generate_series(1, 8) as g(n)
where e.slug = 'jazz-night'
on conflict (code) do update set price = excluded.price, event_id = excluded.event_id;

/* Founders: rows A–F × 10 cols, row base + col×25 + centre (cols 5–6) premium 50 */
insert into seats (event_id, code, "row", label, price, status)
select e.id, e.code || '-' || v.rn || g.n, v.rn, v.rn || g.n,
       v.base + g.n * 25 + case when abs(g.n - 5.5) < 1.5 then 50 else 0 end,
       'available'
from event e
cross join (values ('A',2200),('B',1900),('C',1600),('D',1350),('E',1150),('F',950)) as v(rn, base)
cross join generate_series(1, 10) as g(n)
where e.slug = 'founders-summit'
on conflict (code) do update set price = excluded.price, event_id = excluded.event_id;
