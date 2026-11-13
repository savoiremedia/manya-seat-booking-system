/* Print existing RLS policies + id column identity state.
   Usage: node --env-file=.env scripts/check-state.mjs */
import pg from "pg";

const c = new pg.Client({
  connectionString: process.env.SUPABASE_TRANSACTION_URL,
  ssl: { rejectUnauthorized: false },
});
await c.connect();
const p = await c.query(
  `select tablename, policyname, cmd, roles from pg_policies where schemaname='public' order by tablename`,
);
console.log("policies:", JSON.stringify(p.rows));
const i = await c.query(
  `select table_name, column_name, is_identity, column_default
   from information_schema.columns where table_schema='public' and column_name='id'`,
);
console.log("ids:", JSON.stringify(i.rows));
const ext = await c.query(
  `select extname from pg_extension where extname in ('pgcrypto','pg_net')`,
);
console.log("extensions:", JSON.stringify(ext.rows));
await c.end();
