/* Post-migration verification.
   Usage: node --env-file=.env scripts/verify-db.mjs */
import pg from "pg";

const c = new pg.Client({
  connectionString: process.env.SUPABASE_TRANSACTION_URL,
  ssl: { rejectUnauthorized: false },
});
await c.connect();

const one = async (label, sql) => {
  const { rows } = await c.query(sql);
  console.log(label + ":", JSON.stringify(rows));
};

await one(
  "booking column types",
  `select column_name, data_type from information_schema.columns
   where table_schema='public' and table_name='bookings'
     and column_name in ('expires_at','submitted_at','decided_at','email_sent_at','reference','status')`,
);
await one(
  "counts",
  `select (select count(*) from event) events,
 (select count(*) from seats) seats,
          (select count(*) from bookings) bookings,
          (select count(*) from bookings where status='pending_review') pending,
          (select count(*) from bookings where status='approved') approved`,
);
await one(
  "seat prices spot-check",
  `select code, price, status, hold_expires_at is not null as has_timer
   from seats where code in ('JZ-A4','JZ-B6','FS-A4','FS-F2','FS-C7','JZ-D2') order by code`,
);
await one(
  "receipt nos",
  `select reference, receipt_no, status from bookings order by reference`,
);
await one(
  "active-seat index works",
  `select count(*) as active from bookings
   where status in ('held','pending_review','approved')`,
);
await one(
  "functions",
  `select proname from pg_proc where pronamespace='public'::regnamespace
   and proname in ('hold_seat','submit_proof','approve_booking','reject_booking','expire_stale_holds')`,
);
await one(
  "policies",
  `select tablename, policyname, cmd, roles from pg_policies where schemaname='public'`,
);

// RPC smoke test on a throwaway seat: hold → submit → approve → reject path
console.log("--- rpc smoke ---");
try {
  const hold = await c.query(
    `select * from hold_seat('jazz-night', 'JZ-E8', 'Test User', 'test@example.com', '9999999999')`,
  );
  const b = hold.rows[0];
  console.log("held:", b.reference, b.status, "amount", b.amount, "expires_in_s", Math.round((new Date(b.expires_at) - Date.now()) / 1000));
  const sub = await c.query(`select status from submit_proof($1, 'demo://upi')`, [b.reference]);
  console.log("submitted:", sub.rows[0].status);
  const app = await c.query(`select status, receipt_no from approve_booking($1)`, [b.reference]);
  console.log("approved:", JSON.stringify(app.rows[0]));
  const dup = await c.query(`select status from reject_booking($1)`, [b.reference]).catch((e) => ({ rows: [{ err: e.message }] }));
  console.log("reject-after-approve (expect error):", JSON.stringify(dup.rows[0]));
  // clean up: remove the test booking entirely so receipt numbering stays clean
  await c.query(`delete from bookings where reference=$1`, [b.reference]);
  await c.query(`update seats set status='available', hold_expires_at=null where code='JZ-E8'`);
  console.log("cleaned up JZ-E8");
} catch (e) {
  console.log("SMOKE FAIL:", e.message);
}

await c.end();
