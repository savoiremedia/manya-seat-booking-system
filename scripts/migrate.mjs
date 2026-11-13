/* Apply every supabase/migrations/*.sql in order over SUPABASE_TRANSACTION_URL.
   Each file runs as a single query packet → one atomic transaction.
   Usage: node --env-file=.env scripts/migrate.mjs */
import pg from "pg";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("../supabase/migrations/", import.meta.url));
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

const client = new pg.Client({
  connectionString: process.env.SUPABASE_TRANSACTION_URL,
  ssl: { rejectUnauthorized: false },
  query_timeout: 60_000,
});
await client.connect();

let failed = false;
for (const f of files) {
  const sql = readFileSync(dir + f, "utf8");
  try {
    await client.query(sql);
    console.log("applied:", f);
  } catch (e) {
    console.log("FAILED:", f, "→", e.message);
    failed = true;
    break;
  }
}
await client.end();
process.exit(failed ? 1 : 0);
