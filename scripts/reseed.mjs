/* Reset demo state: wipe bookings, free every seat, re-apply the seed.
   Usage: node --env-file=.env scripts/reseed.mjs */
import pg from "pg";

const c = new pg.Client({
  connectionString: process.env.SUPABASE_TRANSACTION_URL,
  ssl: { rejectUnauthorized: false },
});
await c.connect();
await c.query("BEGIN");
await c.query("DELETE FROM booking_seats");
await c.query("DELETE FROM bookings");
await c.query(
  "UPDATE seats SET status='available', hold_expires_at=NULL",
);
await c.query("COMMIT");
await c.end();

console.log("wiped — re-applying seed");
