/* Live probe #3: realtime for anonymous-auth visitors.
   Usage: node --env-file=.env scripts/probe-realtime-anon.mjs */
import pg from "pg";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const sb = createClient(url, key, {
  realtime: { params: { eventsPerSecond: 10 } },
});

const { data: auth, error: authErr } = await sb.auth.signInAnonymously();
if (authErr) {
  console.log("anonymous sign-in FAILED:", authErr.message);
  process.exit(1);
}
console.log("anonymous sign-in: ok (user", auth.user?.id.slice(0, 8), ")");

let got = 0;
const channel = sb
  .channel("probe-seats-anon-auth")
  .on("postgres_changes", { event: "*", schema: "public", table: "seats" }, (payload) => {
    got++;
    console.log("event:", payload.eventType, JSON.stringify(payload.new).slice(0, 120));
  })
  .subscribe((status) => console.log("subscribe status:", status));

await new Promise((r) => setTimeout(r, 4000));

const c = new pg.Client({
  connectionString: process.env.SUPABASE_TRANSACTION_URL,
  ssl: { rejectUnauthorized: false },
});
await c.connect();
const code = "JZ-A1";
await c.query("update seats set status='held', hold_expires_at = now() + interval '1 minute' where code=$1", [code]);
await new Promise((r) => setTimeout(r, 3000));
await c.query("update seats set status='available', hold_expires_at = null where code=$1", [code]);
await new Promise((r) => setTimeout(r, 4000));
await c.end();

console.log(`received ${got} events`);
process.exit(0);
