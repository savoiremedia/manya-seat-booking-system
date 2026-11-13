/* Live probe #2: realtime delivery with an authenticated admin session.
   Usage: node --env-file=.env scripts/probe-realtime-auth.mjs */
import pg from "pg";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const sb = createClient(url, key, {
  realtime: { params: { eventsPerSecond: 10 } },
});

const { data: auth, error: authErr } = await sb.auth.signInWithPassword({
  email: process.env.ADMIN_EMAIL,
  password: process.env.ADMIN_PASS,
});
console.log("sign-in:", authErr ? `FAIL ${authErr.message}` : `ok (${auth.user?.email})`);

let got = 0;
const channel = sb
  .channel("probe-seats-auth")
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
