/* Inspect constraints on event/seats and test whether
   ALTER COLUMN ... TYPE uuid USING <other column> is allowed.
   Usage: node --env-file=.env scripts/inspect-fk.mjs */
import pg from "pg";

const c = new pg.Client({
  connectionString: process.env.SUPABASE_TRANSACTION_URL,
  ssl: { rejectUnauthorized: false },
});
await c.connect();

const cons = await c.query(
  `select conrelid::regclass::text as tbl, conname, contype, pg_get_constraintdef(oid) as def
     from pg_constraint
    where connamespace = 'public'::regnamespace
    order by tbl, contype`,
);
console.log("constraints:", JSON.stringify(cons.rows, null, 1));

const idents = await c.query(
  `select table_name, is_identity, column_default, is_nullable, data_type
     from information_schema.columns
    where table_schema='public' and column_name='id' order by table_name`,
);
console.log("id columns:", JSON.stringify(idents.rows, null, 1));

// temp-table experiment: can USING reference another column?
try {
  await c.query("BEGIN");
  await c.query("CREATE TEMP TABLE _utest (a bigint, b uuid)");
  await c.query("INSERT INTO _utest VALUES (1, gen_random_uuid())");
  await c.query("ALTER TABLE _utest ALTER COLUMN a TYPE uuid USING b");
  const r = await c.query("SELECT a, b, a = b AS same FROM _utest");
  console.log("USING-other-column: OK", JSON.stringify(r.rows));
  await c.query("ROLLBACK");
} catch (e) {
  console.log("USING-other-column: FAILED →", e.message);
  await c.query("ROLLBACK").catch(() => {});
}

await c.end();
