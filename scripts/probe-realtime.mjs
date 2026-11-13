/* Inspect Realtime publication + replica identity.
   Usage: node --env-file=.env scripts/probe-realtime.mjs */
import pg from "pg";

const c = new pg.Client({
  connectionString: process.env.SUPABASE_TRANSACTION_URL,
  ssl: { rejectUnauthorized: false },
});
await c.connect();

const pub = await c.query(
  `select pubname, puballtables from pg_publication where pubname = 'supabase_realtime'`,
);
console.log("publication:", JSON.stringify(pub.rows));

const tables = await c.query(
  `select schemaname, tablename from pg_publication_tables where pubname = 'supabase_realtime'`,
);
console.log("published tables:", JSON.stringify(tables.rows));

const ri = await c.query(
  `select relname, relreplident from pg_class where relname in ('seats','bookings','event')`,
);
console.log("replica identity:", JSON.stringify(ri.rows)); // d=default, f=full, i=index, n=nothing

await c.end();
