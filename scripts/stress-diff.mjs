/* Stress test: concurrent holds on DIFFERENT seats — all should succeed.
   Usage: node --env-file=.env scripts/stress-diff.mjs <eventSlug> <seatCode1> <seatCode2> ... */
import pg from "pg";

const eventSlug = process.argv[2] ?? "jazz-night";
const seatCodes = process.argv.slice(3);
if (seatCodes.length === 0) {
  console.log("usage: node stress-diff.mjs <eventSlug> <seatCode> ...");
  process.exit(1);
}

let pass = 0;
let fail = 0;
const ok = (label, cond, extra = "") => {
  if (cond) { pass++; console.log(`  ok   ${label}`); }
  else { fail++; console.log(`  FAIL ${label} ${extra}`); }
};

const start = Date.now();
const results = await Promise.all(
  seatCodes.map((code) =>
    fetch("http://localhost:3210/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventSlug, seatCode: code }),
    }).then((r) => ({ code, status: r.status })),
  ),
);
const elapsed = Date.now() - start;

const wins = results.filter((r) => r.status === 200);
const conflicts = results.filter((r) => r.status === 409);
ok(`all ${seatCodes.length} different seats held (got ${wins.length})`, wins.length === seatCodes.length, `${conflicts.length} conflicts`);
wins.forEach((r) => console.log(`    ${r.code} -> 200`));
conflicts.forEach((r) => console.log(`    ${r.code} -> 409 (unexpected)`));

// cleanup: release all
for (const r of results) {
  if (r.status === 200) {
    // we didn't capture references; rely on expiry sweep
  }
}
await fetch("http://localhost:3210/api/bookings", { method: "POST" }); // noop to keep connection warm

console.log(`\n${pass} passed, ${fail} failed (${elapsed}ms for ${seatCodes.length} seats)`);
process.exit(fail ? 1 : 0);
