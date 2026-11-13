/* Probe Supabase IPv4 session/transaction pooler hosts for a working region.
   Uses the password embedded in SUPABASE_DIRECT_URL.
   Usage: node --env-file=.env scripts/find-pooler.mjs */
import pg from "pg";

const ref = "manpupajgbvbndffooim";
const direct = process.env.SUPABASE_DIRECT_URL || "";
const pw = (() => {
  try {
    return decodeURIComponent(new URL(direct).password);
  } catch {
    return "";
  }
})();
if (!pw) {
  console.log("no password parsed from SUPABASE_DIRECT_URL");
  process.exit(1);
}

const regions = [
  "us-east-1", "us-east-2", "us-west-1", "us-west-2",
  "eu-west-1", "eu-west-2", "eu-west-3", "eu-central-1", "eu-north-1",
  "ap-south-1", "ap-south-2", "ap-southeast-1", "ap-southeast-2",
  "ap-northeast-1", "ap-northeast-2", "ap-northeast-3",
  "sa-east-1", "ca-central-1", "af-south-1", "me-south-1",
  "me-central-1", "il-central-1",
];

const tryOne = async (region) => {
  const host = `aws-0-${region}.pooler.supabase.com`;
  const users = [`postgres.${ref}`, "postgres"];
  for (const user of users) {
    const client = new pg.Client({
      connectionString: `postgresql://${user}:${encodeURIComponent(pw)}@${host}:6543/postgres`,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 5000,
      query_timeout: 5000,
    });
    try {
      await client.connect();
      const { rows } = await client.query("select current_database() as db, version() as v");
      await client.end();
      return { region, user, ok: rows[0] };
    } catch (e) {
      try { await client.end(); } catch { /* ignore */ }
      if (user === users[0]) continue; // try plain postgres user too
      return { region, user, err: String(e.message).slice(0, 60) };
    }
  }
  return null;
};

const results = await Promise.all(regions.map((r) => tryOne(r).catch((e) => ({ region: r, err: e.message }))));
for (const r of results) {
  if (!r) continue;
  if (r.ok) console.log(`WORKS: ${r.region} user=${r.user} db=${r.ok.db}`);
}
const failures = results.filter((r) => r && r.err).slice(0, 5);
console.log("sample failures:", failures.map((f) => `${f.region}:${f.err}`).join(" | ") || "none");
const works = results.filter((r) => r && r.ok);
console.log(works.length ? "DONE: pooler found" : "DONE: no pooler region worked");
