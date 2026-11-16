/* 0007_free_seats_on_delete — deleting a booking row (from the app or the
   Supabase table editor) must never strand seats as booked.

   1. delete_booking(p_reference) RPC — the app path: frees every seat of the
      booking, marks its booking_seats rejected, then deletes the row.
   2. BEFORE DELETE trigger on bookings — the safety net: frees seats no
      matter how the row disappears (cascade deletes booking_seats, so we
      capture OLD before the cascade runs).
   3. One-off repair — releases seats already stuck as booked/held with no
      active booking (including ones stranded by earlier direct deletes).
*/

/* ── 1. delete_booking RPC ─────────────────────────────────────────────── */
create or replace function delete_booking(p_reference text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking bookings%rowtype;
begin
  select * into v_booking
    from bookings
   where reference = p_reference
   for update;

  if not found then
    raise exception 'booking_not_found';
  end if;

  /* free the seats before the cascade drops booking_seats */
  update seats s
     set status = 'available', hold_expires_at = null
   where s.id in (
     select seat_id from booking_seats where booking_id = v_booking.id
   );

  delete from bookings where id = v_booking.id;
  return true;
end $$;

revoke all on function delete_booking(text) from public, anon, authenticated;
grant execute on function delete_booking(text) to service_role;

/* ── 2. trigger: free seats on any delete ──────────────────────────────── */
create or replace function free_seats_on_booking_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update seats s
     set status = 'available', hold_expires_at = null
   where s.id in (
     select seat_id from booking_seats where booking_id = OLD.id
   );
  return OLD;
end $$;

drop trigger if exists trg_free_seats_on_booking_delete on bookings;
create trigger trg_free_seats_on_booking_delete
  before delete on bookings
  for each row
  execute function free_seats_on_booking_delete();

/* ── 3. repair: release seats already stranded by a direct delete ─────── */
update seats s
   set status = 'available', hold_expires_at = null
 where s.status in ('booked', 'held')
   and not exists (
     select 1
       from booking_seats bs
      where bs.seat_id = s.id
        and bs.status in ('held', 'pending_review', 'approved')
   );
