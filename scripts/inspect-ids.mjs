/* Report table existence, row counts, id column types.
   Usage: node --env-file=.env scripts/inspect-ids.mjs */
import pg from "pg";

const c = new pg.Client({
  connectionString: process.env.SUPABASE_TRANSACTION_URL,
  ssl: { rejectUnauthorized: false },
});
await c.connect();

const tables = await c.query(
  `select table_name from information_schema.tables
    where table_schema='public' and table_type='BASE TABLE'
    order by table_name`,
);
console.log("tables:", tables.rows.map((r) => r.table_name).join(", "));

for (const { table_name } of tables.rows) {
  const cnt = await c.query(`select count(*)::int as n from "${table_name}"`);
  const id = await c.query(
    `select data_type, is_identity, column_default, is_nullable
       from information_schema.columns
      where table_schema='public' and table_name=$1 and column_name='id'`,
    [table_name],
  );
  console.log(
    ` ${table_name}: rows=${cnt.rows[0].n} id=${JSON.stringify(id.rows[0] ?? "none")}`,
  );
}

const fks = await c.query(
  `select conrelid::regclass::text as tbl, conname, pg_get_constraintdef(oid) as def
     from pg_constraint
    where connamespace='public'::regnamespace and contype='f'`,
);
console.log("fks:", JSON.stringify(fks.rows));

const rpcs = await c.query(
  `select proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and proname in
      ('hold_seat','submit_proof','approve_booking','reject_booking','expire_stale_holds')`,
);
console.log("rpcs:", rpcs.rows.map((r) => r.proname).join(", ") || "none");

await c.end();
