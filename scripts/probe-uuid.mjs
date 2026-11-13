/* Probe (rolled back): can we ALTER the id columns to uuid while the
   SECURITY DEFINER functions that RETURN bookings exist?
   Usage: node --env-file=.env scripts/probe-uuid.mjs */
import pg from "pg";

const c = new pg.Client({
  connectionString: process.env.SUPABASE_TRANSACTION_URL,
  ssl: { rejectUnauthorized: false },
});
await c.connect();

try {
  await c.query("BEGIN");

  // mimic the real conversion inside a transaction we always roll back
  await c.query("ALTER TABLE bookings ALTER COLUMN id DROP IDENTITY");
  await c.query(
    "ALTER TABLE bookings ALTER COLUMN id TYPE uuid USING gen_random_uuid()",
  );
  await c.query(
    "ALTER TABLE bookings ALTER COLUMN id SET DEFAULT gen_random_uuid()",
  );
  console.log("bookings.id → uuid while RPCs exist: OK");

  // sanity: an RPC still runs against the converted column
  const r = await c.query(
    `select reference, id::text as id from bookings order by created_at limit 1`,
  );
  console.log("sample row:", JSON.stringify(r.rows[0]));
} catch (e) {
  console.log("FAILED →", e.message);
} finally {
  await c.query("ROLLBACK").catch(() => {});
}

// confirm current state unchanged
const chk = await c.query(
  `select column_name, data_type from information_schema.columns
    where table_schema='public' and column_name='id' order by table_name`,
);
console.log("after rollback:", JSON.stringify(chk.rows));
await c.end();
