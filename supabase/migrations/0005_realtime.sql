/* 0005_realtime — publish the seats table so the live seat map actually
   receives updates. Nothing was in supabase_realtime before: the public
   seat map silently stayed stale until the next page load.
   seats carries no PII (code, row, label, price, status, hold timer), so
   publishing it to the anon key is safe. REPLICA IDENTITY FULL so UPDATE
   events match the `event_id=eq.<uuid>` client filter. */

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'seats'
  ) then
    alter publication supabase_realtime add table public.seats;
  end if;
end $$;

alter table seats replica identity full;
