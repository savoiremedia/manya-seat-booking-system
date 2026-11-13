/* API smoke tests against the live backend on :3210.
   Usage: node --env-file=.env scripts/smoke-api.mjs  (reseed first) */
const B = "http://localhost:3210";

let passed = 0;
let failed = 0;

const ok = (name, cond, detail = "") => {
  if (cond) {
    passed++;
    console.log("  ok  ", name);
  } else {
    failed++;
    console.log("  FAIL", name, detail);
  }
};

const json = (method, body) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});

async function call(path, init = {}) {
  const res = await fetch(B + path, init);
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* non-json body is fine */
  }
  return { res, data, status: res.status };
}

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

/** Reference of the main smoke-test booking, shared across sections. */
let ref = "";

console.log("- pages -");
{
  const home = await call("/");
  ok("home 200", home.status === 200, String(home.status));
  const jazz = await fetch(`${B}/events/jazz-night`);
  ok("event page 200", jazz.status === 200, String(jazz.status));
  const jazzBody = await jazz.text();
  ok("event page shows the seat map", jazzBody.includes("Seat A1"), "");
  const fs = await fetch(`${B}/events/founders-summit`);
  ok("second event page 200", fs.status === 200, String(fs.status));
  const lookup = await fetch(`${B}/lookup`);
  ok("lookup page 200", lookup.status === 200, String(lookup.status));
  const nope = await fetch(`${B}/events/nope`);
  ok("unknown event page 200 (not-found view)", nope.status === 200, String(nope.status));
}

console.log("- public booking api -");
{
  const bad = await call("/api/bookings", json("POST", "not-json"));
  ok("bad json 400", bad.status === 400, String(bad.status));
  const missing = await call("/api/bookings", json("POST", {}));
  ok("missing fields 400", missing.status === 400 && missing.data.error === "missing_fields", JSON.stringify(missing.data));
  const noSeat = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["ZZ-99"] }));
  ok("unknown seat 409", noSeat.status === 409, String(noSeat.status));
  const noEvent = await call("/api/bookings", json("POST", { eventSlug: "nope", seatCodes: ["JZ-A1"] }));
  ok("unknown event 409", noEvent.status === 409, String(noEvent.status));

  const hold = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-A1"] }));
  ok("hold 200", hold.status === 200, JSON.stringify(hold.data));
  ref = hold.data?.reference ?? "";
  ok("reference shape BK-XXXXXXXX", /^BK-[A-Z0-9]{8}$/.test(ref), ref);
  ok("hold has future expiry", (hold.data?.expiresAt ?? 0) > Date.now(), "");
  ok("hold amount is the seat price", hold.data?.amount === 1420, String(hold.data?.amount));

  const dup = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-A1"] }));
  ok("double hold 409", dup.status === 409, String(dup.status));

  const det = await call(`/api/bookings/${ref}`);
  ok("booking GET 200", det.status === 200, String(det.status));
  ok("booking GET shows held", det.data?.booking?.status === "held", det.data?.booking?.status);
  ok(
    "booking GET shows seat A1 as a seats array",
    Array.isArray(det.data?.seats) &&
      det.data.seats.length === 1 &&
      det.data.seats[0]?.label === "A1",
    JSON.stringify(det.data?.seats),
  );
  const missing404 = await call("/api/bookings/BK-00000000");
  ok("unknown reference 404", missing404.status === 404, String(missing404.status));

  const badName = await call(`/api/bookings/${ref}`, json("PATCH", { name: "", phone: "9812345601" }));
  ok("empty name 400", badName.status === 400, String(badName.status));
  const badEmail = await call(`/api/bookings/${ref}`, json("PATCH", { name: "X", email: "nope", phone: "9812345601" }));
  ok("bad email 400", badEmail.status === 400, String(badEmail.status));
  const shortPhone = await call(`/api/bookings/${ref}`, json("PATCH", { name: "X", phone: "12" }));
  ok("short phone 400", shortPhone.status === 400, String(shortPhone.status));
  const goodDet = await call(`/api/bookings/${ref}`, json("PATCH", { name: "Smoke Tester", email: "smoke@example.com", phone: "+91 98123 45601" }));
  ok("details saved 200", goodDet.status === 200, JSON.stringify(goodDet.data));
  const digits = await call(`/api/bookings/${ref}`);
  ok("phone stored digits-only", digits.data?.booking?.phone === "919812345601", digits.data?.booking?.phone);

  const badImg = await call(`/api/bookings/${ref}/proof`, json("POST", { image: "data:text/html;base64,aGk=" }));
  ok("non-image proof 400", badImg.status === 400, String(badImg.status));
  const proof = await call(`/api/bookings/${ref}/proof`, json("POST", { image: PNG }));
  ok("proof uploaded 200", proof.status === 200, JSON.stringify(proof.data));
  const after = await call(`/api/bookings/${ref}`);
  ok("booking now pending_review", after.data?.booking?.status === "pending_review", after.data?.booking?.status);
  const again = await call(`/api/bookings/${ref}/proof`, json("POST", { image: PNG }));
  ok("second proof 409", again.status === 409, String(again.status));

  const byPhone = await call("/api/lookup?q=9812345601");
  ok("lookup by phone finds it", byPhone.status === 200 && JSON.stringify(byPhone.data).includes(ref), "");
  const byRef = await call(`/api/lookup?q=${ref}`);
  ok("lookup by reference finds it", byRef.status === 200 && byRef.data?.results?.length === 1, "");
  const byEmail = await call("/api/lookup?q=smoke@example.com");
  ok("lookup by email finds it", byEmail.status === 200 && JSON.stringify(byEmail.data).includes(ref), "");
  const shortQ = await call("/api/lookup?q=ab");
  ok("short lookup 400", shortQ.status === 400, String(shortQ.status));

  // release flow: hold A2, then DELETE it, then it can be held again
  const hold2 = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-A2"] }));
  ok("second seat held", hold2.status === 200, String(hold2.status));
  const rel = await call(`/api/bookings/${hold2.data.reference}`, json("DELETE"));
  ok("release 200", rel.status === 200, String(rel.status));
  const reHold = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-A2"] }));
  ok("released seat holdable again", reHold.status === 200, String(reHold.status));
  await call(`/api/bookings/${reHold.data.reference}`, json("DELETE"));

  // multi-seat holds: one reference, one booking, atomic all-or-nothing
  const pair = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-A3", "JZ-A4"] }));
  ok("multi-seat hold 200", pair.status === 200, JSON.stringify(pair.data));
  ok("multi-seat hold shares one reference", /^BK-[A-Z0-9]{8}$/.test(pair.data?.reference ?? ""), pair.data?.reference);
  const pairGet = await call(`/api/bookings/${pair.data?.reference}`);
  ok(
    "multi-seat booking GET lists both seats",
    pairGet.status === 200 &&
      Array.isArray(pairGet.data?.seats) &&
      pairGet.data.seats.length === 2 &&
      pairGet.data.seats.map((s) => s.label).join(",") === "A3,A4",
    JSON.stringify(pairGet.data?.seats),
  );
  ok(
    "multi-seat amount equals the sum of seat prices",
    pairGet.status === 200 &&
      pair.data?.amount ===
        pairGet.data.seats.reduce((sum, s) => sum + s.price, 0),
    `${pair.data?.amount} vs ${JSON.stringify(pairGet.data?.seats?.map((s) => s.price))}`,
  );
  const clashMulti = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-A3", "JZ-A5"] }));
  ok("one taken seat fails the whole hold 409", clashMulti.status === 409, String(clashMulti.status));
  ok(
    "409 names the conflicting seat",
    Array.isArray(clashMulti.data?.seats) && clashMulti.data.seats.includes("JZ-A3"),
    JSON.stringify(clashMulti.data),
  );
  const afterClash = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-A5"] }));
  ok("the untouched seat from a failed bulk hold is still free", afterClash.status === 200, String(afterClash.status));
  await call(`/api/bookings/${afterClash.data?.reference}`, json("DELETE"));
  const tooMany = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-B1", "JZ-B2", "JZ-B3", "JZ-B4", "JZ-B5", "JZ-B6"] }));
  ok("six seats in one booking 400 too_many_seats", tooMany.status === 400 && tooMany.data?.error === "too_many_seats", String(tooMany.status));
  const dupes = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-A6", "JZ-A6"] }));
  ok("duplicate codes dedupe to one seat", dupes.status === 200, String(dupes.status));
  await call(`/api/bookings/${dupes.data?.reference}`, json("DELETE"));
  const pairRel = await call(`/api/bookings/${pair.data?.reference}`, json("DELETE"));
  ok("multi-seat release 200", pairRel.status === 200, String(pairRel.status));
  const pairReHold = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-A3", "JZ-A4"] }));
  ok("released multi seats holdable again", pairReHold.status === 200, String(pairReHold.status));
  await call(`/api/bookings/${pairReHold.data?.reference}`, json("DELETE"));
}

console.log("- admin auth -");
let cookie = "";
{
  const wrong = await call("/api/admin/login", json("POST", { email: process.env.ADMIN_EMAIL, password: "not-the-password" }));
  ok("wrong password 401", wrong.status === 401, String(wrong.status));
  const missingAll = await call("/api/admin/login", json("POST", { password: "x" }));
  ok("missing email 401", missingAll.status === 401, String(missingAll.status));
  const good = await call("/api/admin/login", json("POST", { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASS }));
  ok("correct credentials 200", good.status === 200, String(good.status));
  const raw = good.res.headers.getSetCookie?.() ?? [];
  cookie = raw.map((c) => c.split(";")[0]).join("; ");
  ok("session cookie set", cookie.includes("sb-"), cookie.slice(0, 40));
}

const authed = (path, init) => call(path, { ...init, headers: { ...init.headers, Cookie: cookie } });

console.log("- admin decisions -");
{
  const unauth = await call(`/api/admin/bookings/${ref}`, json("PATCH", { action: "approve" }));
  ok("unauthenticated decision 401", unauth.status === 401, String(unauth.status));
  const unauthBook = await call("/api/admin/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-B1"], name: "X", phone: "9812345603" }));
  ok("unauthenticated counter sale 401", unauthBook.status === 401, String(unauthBook.status));
  const unauthProof = await call(`/api/admin/bookings/${ref}/proof`);
  ok("unauthenticated proof url 401", unauthProof.status === 401, String(unauthProof.status));

  const held = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-B2"] }));
  const heldApprove = await authed(`/api/admin/bookings/${held.data.reference}`, json("PATCH", { action: "approve" }));
  ok("approve a held booking 200 (admin may approve without proof)", heldApprove.status === 200, String(heldApprove.status));
  const heldReject = await authed(`/api/admin/bookings/${held.data.reference}`, json("PATCH", { action: "reject" }));
  ok("reject an approved booking 409", heldReject.status === 409, String(heldReject.status));

  const unknown = await authed(`/api/admin/bookings/${ref}`, json("PATCH", { action: "wat" }));
  ok("unknown action 400", unknown.status === 400 && unknown.data.error === "unknown_action", JSON.stringify(unknown.data));

  const badCounter = await authed("/api/admin/bookings", json("POST", { eventSlug: "founders-summit", seatCodes: ["FS-E10"], name: "Counter Buyer", phone: "12" }));
  ok("counter sale short phone 400", badCounter.status === 400, String(badCounter.status));
  const counter = await authed("/api/admin/bookings", json("POST", { eventSlug: "founders-summit", seatCodes: ["FS-E10"], name: "Counter Buyer", phone: "+91 98123 45603", email: "counter@example.com" }));
  ok("counter sale 200", counter.status === 200, JSON.stringify(counter.data));
  ok("counter sale gets a receipt no", !!counter.data?.receiptNo, String(counter.data?.receiptNo));
  const counterGet = await call(`/api/bookings/${counter.data.reference}`);
  ok("counter sale is already approved", counterGet.data?.booking?.status === "approved", counterGet.data?.booking?.status);
  const counterDup = await authed("/api/admin/bookings", json("POST", { eventSlug: "founders-summit", seatCodes: ["FS-E10"], name: "Counter Buyer", phone: "9812345603" }));
  ok("counter sale on booked seat 409", counterDup.status === 409, String(counterDup.status));

  const clash = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-C3"] }));
  const clashAdmin = await authed("/api/admin/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-C3"], name: "Clash", phone: "9812345604" }));
  ok("counter sale on held seat 409", clashAdmin.status === 409, String(clashAdmin.status));
  await call(`/api/bookings/${clash.data.reference}`, json("DELETE"));

  const proofUrl = await authed(`/api/admin/bookings/${ref}/proof`, {});
  ok("admin proof url 200", proofUrl.status === 200 && typeof proofUrl.data?.url === "string", String(proofUrl.status));

  const approve = await authed(`/api/admin/bookings/${ref}`, json("PATCH", { action: "approve", note: "amount matched" }));
  ok("approve 200 + receipt no", approve.status === 200 && !!approve.data?.receiptNo, JSON.stringify(approve.data));
  const approvedGet = await call(`/api/bookings/${ref}`);
  ok("approved booking status", approvedGet.data?.booking?.status === "approved", approvedGet.data?.booking?.status);
  const reApprove = await authed(`/api/admin/bookings/${ref}`, json("PATCH", { action: "approve" }));
  ok("re-approve 409", reApprove.status === 409, String(reApprove.status));

  // reject flow on a fresh submission
  const rHold = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-D4"] }));
  await call(`/api/bookings/${rHold.data.reference}`, json("PATCH", { name: "Reject Me", phone: "9812345605" }));
  await call(`/api/bookings/${rHold.data.reference}/proof`, json("POST", { image: PNG }));
  const reject = await authed(`/api/admin/bookings/${rHold.data.reference}`, json("PATCH", { action: "reject", note: "wrong amount" }));
  ok("reject 200", reject.status === 200, String(reject.status));
  const rejectedGet = await call(`/api/bookings/${rHold.data.reference}`);
  ok("rejected booking status", rejectedGet.data?.booking?.status === "rejected", rejectedGet.data?.booking?.status);
  const reHoldRejected = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-D4"] }));
  ok("rejected seat holdable again", reHoldRejected.status === 200, String(reHoldRejected.status));
  await call(`/api/bookings/${reHoldRejected.data.reference}`, json("DELETE"));
}

console.log("- session logout -");
{
  const out = await call("/api/admin/logout", json("POST"));
  ok("logout 200", out.status === 200, String(out.status));
  // Supabase access tokens stay locally-valid until expiry, so the old cookie
  // header can still pass getUser() for a while. What logout must do is clear
  // the session cookies — replay those cleared values and the API must 401.
  const cleared = (out.res.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  const after = await call("/api/admin/bookings", {
    ...json("POST", { eventSlug: "jazz-night", seatCodes: ["JZ-E5"], name: "X", phone: "9812345606" }),
    headers: { ...json("POST").headers, Cookie: cleared },
  });
  ok("cleared cookie rejected 401", after.status === 401, String(after.status));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
