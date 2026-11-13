/* 0004_admin_book — book a seat directly from the admin side.
   admin_book_seat(...): one atomic transaction — sweep → lock → verify →
   insert an already-APPROVED booking with a sequenced receipt number →
   flip the seat green. Mirrors hold_seat + approve_booking, collapsed for
   counter sales (no QR/upload step).
   Also makes hold_seat store NULL (not '') when no email is supplied. */

/* ── 1. hold_seat: store NULL for empty email ─────────────────────────── */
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
  values (v_seat.event_id, v_seat.id, p_name, nullif(trim(p_email), ''), p_phone, v_seat.price,
          'held', now(), now() + interval '15 minutes', v_ref)
  returning * into v_booking;

  update seats set status = 'held', hold_expires_at = v_booking.expires_at
   where id = v_seat.id;

  return v_booking;
end $$;

/* ── 2. admin_book_seat: hold + approve in one go ─────────────────────── */
create or replace function admin_book_seat(
  p_event_slug text, p_seat_code text,
  p_name text, p_email text, p_phone text
) returns bookings
language plpgsql security definer set search_path = public as $$
declare
  v_seat    seats%rowtype;
  v_booking bookings%rowtype;
  v_code    text;
  v_seq     bigint;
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

  -- serialize receipt sequencing per event (same pattern as approve_booking)
  select code into v_code from event where id = v_seat.event_id for update;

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

  insert into bookings (event_id, seat_id, name, email, phone, amount,
                        status, created_at, submitted_at, decided_at,
                        receipt_no, decision_note, reference)
  values (v_seat.event_id, v_seat.id, p_name, nullif(trim(p_email), ''), p_phone, v_seat.price,
          'approved', now(), now(), now(),
          v_code || '-' || lpad(v_seq::text, 4, '0'),
          'Booked at the counter by admin',
          v_ref)
  returning * into v_booking;

  update seats set status = 'booked', hold_expires_at = null
   where id = v_seat.id;

  return v_booking;
end $$;

revoke all on function admin_book_seat(text, text, text, text, text) from public, anon, authenticated;
grant execute on function admin_book_seat(text, text, text, text, text) to service_role;
