/* 0018_clear_bookings — admin bulk wipe of bookings.

   Deletes every booking (optionally scoped to one event via p_event_id) and
   returns the number of rows removed. The existing BEFORE DELETE trigger
   (trg_free_stalls_on_booking_delete) releases the tables automatically, so no
   seat is left stuck in held/booked after a clear. */

create or replace function clear_bookings(p_event_id uuid default null)
returns integer
  language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with gone as (
    delete from bookings
     where p_event_id is null or event_id = p_event_id
     returning id
  ) select count(*) into n from gone;
  return n;
end $$;

revoke all on function clear_bookings(uuid) from public, anon, authenticated;
grant execute on function clear_bookings(uuid) to service_role;
