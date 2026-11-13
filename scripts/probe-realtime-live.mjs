/* Live probe: subscribe to seats changes over Realtime and flip one seat
   via SQL to see if the payload arrives.
   Usage: node --env-file=.env scripts/probe-realtime-live.mjs */
import pg from "pg";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
console.log("supabase url host:", new URL(url).host);

const sb = createClient(url, key, {
  realtime: { params: { eventsPerSecond: 10 } },
});

let got = [];
const channel = sb
  .channel("probe-seats")
  .on("postgres_changes", { event: "*", schema: "public", table: "seats" }, (payload) => {
    got.push(payload);
    console.log("event:", payload.eventType, JSON.stringify(payload.new).slice(0, 140));
  })
  .subscribe((status) => console.log("subscribe status:", status));

await new Promise((r) => setTimeout(r, 4000)); // let the channel join

const c = new pg.Client({
  connectionString: process.env.SUPABASE_TRANSACTION_URL,
  ssl: { rejectUnauthorized: false },
});
await c.connect();
const seat = await c.query(
  "select code from seats where event_id = (select id from event where slug='jazz-night') order by code limit 1",
);
const code = seat.rows[0].code;
console.log("flipping", code, "-> held, then back");
await c.query("update seats set status='held', hold_expires_at = now() + interval '1 minute' where code=$1", [code]);
await new Promise((r) => setTimeout(r, 3000));
await c.query("update seats set status='available', hold_expires_at = null where code=$1", [code]);
await new Promise((r) => setTimeout(r, 4000));
await c.end();

console.log(`\nreceived ${got.length} events`);
process.exit(0);
