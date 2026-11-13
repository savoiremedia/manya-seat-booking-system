/* Quick connectivity test over SUPABASE_TRANSACTION_URL.
   Usage: node --env-file=.env scripts/test-conn.mjs */
import pg from "pg";

const url = process.env.SUPABASE_TRANSACTION_URL;
if (!url) {
  console.log("FAIL: SUPABASE_TRANSACTION_URL missing");
  process.exit(1);
}
const c = new pg.Client({
  connectionString: url,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 8000,
});
await c.connect();
const r = await c.query("select current_database() as db, current_user as u");
console.log("OK", JSON.stringify(r.rows[0]));
const t = await c.query(
  `select table_name from information_schema.tables
   where table_schema='public' and table_name in ('event','seats','bookings')`,
);
console.log("tables:", t.rows.map((x) => x.table_name).join(","));
await c.end();
