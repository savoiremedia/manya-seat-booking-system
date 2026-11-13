/* Confirm JZ-E5 seat state right after the stress test release.
   Usage: node --env-file=.env scripts/stress-check.mjs */
import pg from "pg";

const c = new pg.Client({
  connectionString: process.env.SUPABASE_TRANSACTION_URL,
  ssl: { rejectUnauthorized: false },
});
await c.connect();

const seat = await c.query("select status, hold_expires_at from seats where code=$1", [
  "JZ-E5",
]);
console.log("JZ-E5 seat:", JSON.stringify(seat.rows[0]));

const b = await c.query(
  `select reference, status from bookings
     where seat_id=(select id from seats where code=$1)
     order by created_at desc limit 1`,
  ["JZ-E5"],
);
console.log("latest booking:", JSON.stringify(b.rows[0] ?? null));

await c.end();
