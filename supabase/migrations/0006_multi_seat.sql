/* 0006_multi_seat — one booking may cover 1..5 seats.
   Normalizes the single bookings.seat_id link into a booking_seats junction
   with its own mirrored status (so the active-booking-per-seat backstop
   survives as a partial unique index), migrates existing rows, drops the
   column, and rewrites the RPCs for arrays:
     hold_seats(...)   — sweep → lock ALL seats in code order → verify →
                         one booking, one reference, amount = Σ prices,
                         atomic (all-or-nothing)
     submit_proof / approve_booking / reject_booking / expire_stale_holds /
     admin_book_seats(...) — flip every seat of the booking
   Replaces hold_seat / admin_book_seat; the old single-seat functions are
   dropped. Applied by scripts/migrate.mjs over SUPABASE_TRANSACTION_URL. */

/* ── 1. Junction table ────────────────────────────────────────────────── */
create table if not exists booking_seats (
  booking_id uuid not null references bookings(id) on delete cascade,
  seat_id    uuid not null references seats(id) on delete cascade,
  /* mirror of bookings.status for these two rows — kept in sync by the RPCs
     so the partial unique index below enforces one ACTIVE booking per seat */
  status     text not null default 'held'
    check (status in ('held', 'pending_review', 'approved', 'rejected', 'expired')),
  primary key (booking_id, seat_id)
);

insert into booking_seats (booking_id, seat_id, status)
select id, seat_id, status from bookings
on conflict (booking_id, seat_id) do nothing;

create unique index if not exists booking_seats_active_seat
  on booking_seats(seat_id) where status in ('held', 'pending_review', 'approved');

create index if not exists booking_seats_booking_idx on booking_seats(booking_id);

/* ── 2. Drop the single-seat link ─────────────────────────────────────── */
drop index if exists bookings_active_seat;
alter table bookings drop column if exists seat_id;

alter table booking_seats enable row level security;
drop policy if exists booking_seats_read on booking_seats;
create policy booking_seats_read on booking_seats
  for select to authenticated using (true);
grant select on table booking_seats to authenticated;

/* ── 3. expire_stale_holds: expire bookings, their junction rows, frees ── */
create or replace function expire_stale_holds() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with x as (
    update bookings set status = 'expired'
     where status = 'held' and expires_at is not null and expires_at < now()
     returning id
  )
  select count(*) into n from x;

  update booking_seats bs
     set status = 'expired'
   from bookings bk
   where bs.booking_id = bk.id
     and bk.status = 'expired'
     and bs.status in ('held', 'pending_review', 'approved');

  update seats s
     set status = 'available', hold_expires_at = null
   where s.status = 'held'
     and not exists (
       select 1 from booking_seats bs
        where bs.seat_id = s.id
          and bs.status in ('held', 'pending_review', 'approved')
     );
  return n;
end $$;

/* ── 4. hold_seats: atomic multi-seat hold ─────────────────────────────── */
create or replace function hold_seats(
  p_event_slug text, p_seat_codes text[],
  p_name text, p_email text, p_phone text
) returns bookings
language plpgsql security definer set search_path = public as $$
declare
  v_locked   seats[];
  v_booking  bookings%rowtype;
  v_ref      text;
  v_try      integer := 0;
  v_amount   integer;
  v_bad      text;
  v_event    uuid;
begin
  perform expire_stale_holds();

  if p_seat_codes is null or array_length(p_seat_codes, 1) is null then
    raise exception 'no_seats';
  end if;
  p_seat_codes := (select array_agg(distinct c) from unnest(p_seat_codes) as c);
  if array_length(p_seat_codes, 1) > 5 then
    raise exception 'too_many_seats';
  end if;

  select id into v_event from event where slug = p_event_slug;
  if v_event is null then
    raise exception 'seat_not_found';
  end if;

  -- lock every requested seat in deterministic (code) order for all-or-nothing
  select array_agg(t.*) into v_locked
    from (select * from seats
           where code = any(p_seat_codes) and event_id = v_event
           order by code
           for update) t;

  if v_locked is null or array_length(v_locked, 1) <> array_length(p_seat_codes, 1) then
    raise exception 'seat_not_found';
  end if;

  v_bad := (select string_agg((elem).code, ',')
              from unnest(v_locked) elem where elem.status <> 'available');
  if v_bad is not null then
    raise exception 'seat_unavailable' using detail = v_bad;
  end if;

  select sum((elem).price) into v_amount from unnest(v_locked) elem;

  loop
    v_try := v_try + 1;
    v_ref := 'BK-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from bookings where reference = v_ref);
    if v_try > 10 then raise exception 'reference_generation_failed'; end if;
  end loop;

  insert into bookings (event_id, name, email, phone, amount,
                        status, created_at, expires_at, reference)
  values (v_event, p_name, nullif(trim(p_email), ''), p_phone, v_amount,
          'held', now(), now() + interval '15 minutes', v_ref)
  returning * into v_booking;

  insert into booking_seats (booking_id, seat_id, status)
  select v_booking.id, (elem).id, 'held' from unnest(v_locked) elem;

  update seats s
     set status = 'held', hold_expires_at = v_booking.expires_at
   where s.id in (select (elem).id from unnest(v_locked) elem);

  return v_booking;
end $$;

/* ── 5. submit_proof: queue EVERY seat of the booking for review ───────── */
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
  update booking_seats set status = 'pending_review' where booking_id = v_booking.id;
  -- grey seats with no countdown = under review
  update seats set hold_expires_at = null
   where id in (select seat_id from booking_seats where booking_id = v_booking.id);
  return v_booking;
end $$;

/* ── 6. approve_booking: green every seat, serial receipt ──────────────── */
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

  update booking_seats set status = 'approved' where booking_id = v_booking.id;

  update seats s
     set status = 'booked', hold_expires_at = null
   where s.id in (select seat_id from booking_seats where booking_id = v_booking.id);

  return v_booking;
end $$;

/* ── 7. reject_booking: free every seat ────────────────────────────────── */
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

  update booking_seats set status = 'rejected' where booking_id = v_booking.id;

  update seats s
     set status = 'available', hold_expires_at = null
   where s.id in (select seat_id from booking_seats where booking_id = v_booking.id);
  return v_booking;
end $$;

/* ── 8. admin_book_seats: counter sale, held + approved in one go ──────── */
create or replace function admin_book_seats(
  p_event_slug text, p_seat_codes text[],
  p_name text, p_email text, p_phone text
) returns bookings
language plpgsql security definer set search_path = public as $$
declare
  v_locked   seats[];
  v_booking  bookings%rowtype;
  v_code     text;
  v_seq      bigint;
  v_ref      text;
  v_try      integer := 0;
  v_amount   integer;
  v_bad      text;
  v_event    uuid;
begin
  perform expire_stale_holds();

  if p_seat_codes is null or array_length(p_seat_codes, 1) is null then
    raise exception 'no_seats';
  end if;
  p_seat_codes := (select array_agg(distinct c) from unnest(p_seat_codes) as c);
  if array_length(p_seat_codes, 1) > 5 then
    raise exception 'too_many_seats';
  end if;

  select id into v_event from event where slug = p_event_slug;
  if v_event is null then
    raise exception 'seat_not_found';
  end if;

  select array_agg(t.*) into v_locked
    from (select * from seats
           where code = any(p_seat_codes) and event_id = v_event
           order by code
           for update) t;

  if v_locked is null or array_length(v_locked, 1) <> array_length(p_seat_codes, 1) then
    raise exception 'seat_not_found';
  end if;

  v_bad := (select string_agg((elem).code, ',')
              from unnest(v_locked) elem where elem.status <> 'available');
  if v_bad is not null then
    raise exception 'seat_unavailable' using detail = v_bad;
  end if;

  select sum((elem).price) into v_amount from unnest(v_locked) elem;

  -- serialize receipt sequencing per event (same pattern as approve_booking)
  select code into v_code from event where id = v_event for update;

  select coalesce(max(nullif(regexp_replace(receipt_no, '^[A-Z]+-', ''), '')::bigint), 0) + 1
    into v_seq
    from bookings
   where receipt_no like v_code || '-%';

  loop
    v_try := v_try + 1;
    v_ref := 'BK-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from bookings where reference = v_ref);
    if v_try > 10 then raise exception 'reference_generation_failed'; end if;
  end loop;

  insert into bookings (event_id, name, email, phone, amount,
                        status, created_at, submitted_at, decided_at,
                        receipt_no, decision_note, reference)
  values (v_event, p_name, nullif(trim(p_email), ''), p_phone, v_amount,
          'approved', now(), now(), now(),
          v_code || '-' || lpad(v_seq::text, 4, '0'),
          'Booked at the counter by admin',
          v_ref)
  returning * into v_booking;

  insert into booking_seats (booking_id, seat_id, status)
  select v_booking.id, (elem).id, 'approved' from unnest(v_locked) elem;

  update seats s
     set status = 'booked', hold_expires_at = null
   where s.id in (select (elem).id from unnest(v_locked) elem);

  return v_booking;
end $$;

/* ── 9. Drop the single-seat functions ─────────────────────────────────── */
drop function if exists hold_seat(text, text, text, text, text);
drop function if exists admin_book_seat(text, text, text, text, text);

revoke all on function expire_stale_holds()              from public, anon, authenticated;
revoke all on function hold_seats(text, text[], text, text, text) from public, anon, authenticated;
revoke all on function submit_proof(text, text)          from public, anon, authenticated;
revoke all on function approve_booking(text)             from public, anon, authenticated;
revoke all on function reject_booking(text)              from public, anon, authenticated;
revoke all on function admin_book_seats(text, text[], text, text, text) from public, anon, authenticated;

grant execute on function expire_stale_holds()              to service_role;
grant execute on function hold_seats(text, text[], text, text, text) to service_role;
grant execute on function submit_proof(text, text)          to service_role;
grant execute on function approve_booking(text)             to service_role;
grant execute on function reject_booking(text)              to service_role;
grant execute on function admin_book_seats(text, text[], text, text, text) to service_role;
