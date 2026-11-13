/* Stress test: concurrent holds on the SAME seat.
   Exactly one should win (200); every other request must get 409 seat_unavailable.
   Verifies the DB-level `FOR UPDATE` lock + `bookings_active_seat` partial unique index.
   Usage: node --env-file=.env scripts/stress.mjs <concurrency> <eventSlug> <seatCode>
   Default: 50 concurrent holds on JZ-E5 (jazz-night). */
import pg from "pg";

const concurrency = Number(process.argv[2] ?? 50);
const eventSlug = process.argv[3] ?? "jazz-night";
const seatCode = process.argv[4] ?? "E5";
const B = process.env.SMOKE_BASE ?? "http://localhost:3210";

let pass = 0;
let fail = 0;
const ok = (label, cond, extra = "") => {
  if (cond) { pass++; console.log(`  ok   ${label}`); }
  else { fail++; console.log(`  FAIL ${label} ${extra}`); }
};

const c = new pg.Client({
  connectionString: process.env.SUPABASE_TRANSACTION_URL,
  ssl: { rejectUnauthorized: false },
});
await c.connect();

const seat = await c.query(
  `select s.id, s.code, s.status from seats s join event e on e.id=s.event_id
    where e.slug=$1 and s.code=$2`,
  [eventSlug, seatCode],
);
if (seat.rows.length === 0) {
  console.log(`seat ${seatCode} not found in ${eventSlug}`);
  process.exit(1);
}
console.log(`seat ${seatCode} status before stress: ${seat.rows[0].status}`);

// fire N concurrent holds
const start = Date.now();
const results = await Promise.all(
  Array.from({ length: concurrency }, () =>
    fetch(`${B}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventSlug, seatCode }),
    }).then((r) => r.json().then((d) => ({ status: r.status, body: d }))),
  ),
);
const elapsed = Date.now() - start;

const wins = results.filter((r) => r.status === 200);
const conflicts = results.filter((r) => r.status === 409);
const others = results.filter((r) => r.status !== 200 && r.status !== 409);

ok(`exactly one winner (got ${wins.length})`, wins.length === 1);
if (wins.length === 1) {
  ok(`winner reference issued`, /^BK-[A-Z0-9]{8}$/.test(wins[0].body.reference ?? ""), JSON.stringify(wins[0].body));
}
ok(`all others 409 (got ${conflicts.length})`, conflicts.length === concurrency - 1, `${others.length} non-409/non-200`);
others.forEach((r, i) => console.log(`    other #${i}: status=${r.status} body=`, JSON.stringify(r.body)?.slice(0, 120)));

// verify seat state via direct DB (API seat mapper omits status)
const afterHold = await c.query(
  `select status from seats where code=$1`, [seatCode],
);
ok(`seat status held in DB`, afterHold.rows[0].status === "held", afterHold.rows[0].status);

// cleanup: release the winning hold so the seat is free again
if (wins.length === 1) {
  await fetch(`${B}/api/bookings/${wins[0].body.reference}`, { method: "DELETE" });
  await c.query(`select expire_stale_holds()`);
  const final = await c.query(`select status from seats where code=$1`, [seatCode]);
  ok(`seat freed after release`, final.rows[0].status === "available", final.rows[0].status);
}

console.log(`\n${pass} passed, ${fail} failed  (${elapsed}ms for ${concurrency} concurrent holds)`);
await c.end();
process.exit(fail ? 1 : 0);
