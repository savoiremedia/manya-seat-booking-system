/* Read-only schema introspection over SUPABASE_DIRECT_URL.
   Usage: node --env-file=.env scripts/introspect.mjs */
import pg from "pg";

const client = new pg.Client({
  connectionString: process.env.SUPABASE_TRANSACTION_URL,
  ssl: { rejectUnauthorized: false },
});
await client.connect();

const q = async (label, sql) => {
  const { rows } = await client.query(sql);
  console.log(`\n=== ${label} ===`);
  for (const r of rows) console.log(JSON.stringify(r));
};

await q(
  "columns",
  `select table_name, column_name, data_type, is_nullable, column_default
   from information_schema.columns
   where table_schema='public' and table_name in ('event','seats','bookings')
   order by table_name, ordinal_position`,
);
await q(
  "constraints",
  `select conrelid::regclass as tbl, conname, pg_get_constraintdef(oid) as def
   from pg_constraint
   where connamespace='public'::regnamespace
   order by 1, 2`,
);
await q(
  "indexes",
  `select tablename, indexname, indexdef from pg_indexes
   where schemaname='public' order by tablename, indexname`,
);
await q(
  "rls",
  `select c.relname, c.relrowsecurity, c.relforcerowsecurity
   from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relkind='r' order by 1`,
);
await q(
  "realtime publication",
  `select tablename from pg_publication_tables
   where pubname='supabase_realtime' order by tablename`,
);
await q(
  "enums",
  `select t.typname as name, e.enumlabel as label
   from pg_type t join pg_enum e on t.oid=e.enumtypid
   order by t.typname, e.enumsortorder`,
);
await q(
  "policies",
  `select tablename, policyname, cmd, qual, with_check
   from pg_policies where schemaname='public' order by tablename, policyname`,
);

await client.end();
