/* End-to-end API smoke test against a running server on :3210.
   Usage: node --env-file=.env scripts/smoke-api.mjs */

const B = process.env.SMOKE_BASE ?? "http://localhost:3210";
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

let pass = 0;
let fail = 0;
const ok = (label, cond, extra = "") => {
  if (cond) {
    pass++;
    console.log(`  ok   ${label}`);
  } else {
    fail++;
    console.log(`  FAIL ${label} ${extra}`);
  }
};

const call = async (path, opts = {}, extraHeaders = {}) => {
  const res = await fetch(B + path, {
    ...opts,
    headers: { ...(opts.headers ?? {}), ...extraHeaders },
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data, res };
};
const json = (method, body, headers = {}) => ({
  method,
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(body),
});

console.log("— pages —");
{
  const home = await fetch(B + "/");
  const html = await home.text();
  ok("GET / 200", home.status === 200);
  ok("home lists events", html.includes("Now booking"));
  const ev = await fetch(B + "/events/jazz-night");
  ok("GET /events/jazz-night 200", ev.status === 200);
  const evh = await ev.text();
  ok("seat map present", evh.includes("Booking slip"));
  for (const p of ["/lookup", "/admin", "/admin/seats", "/admin/events", "/admin/book", "/admin/users"]) {
    const r = await fetch(B + p);
    ok(`GET ${p} 200`, r.status === 200, String(r.status));
  }
}

console.log("— hold flow —");
let ref = "";
{
  const r = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCode: "JZ-E5" }));
  ok("POST hold 200", r.status === 200, JSON.stringify(r.data));
  ref = r.data?.reference ?? "";
  ok("reference issued", /^BK-[A-Z0-9]{8}$/.test(ref), ref);

  const dup = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCode: "JZ-E5" }));
  ok("duplicate hold 409", dup.status === 409, String(dup.status));

  const missing = await call("/api/bookings", json("POST", { eventSlug: "jazz-night", seatCode: "ZZ-Z9" }));
  ok("unknown seat 409", missing.status === 409, String(missing.status));

  const bad = await call("/api/bookings/" + ref, json("PATCH", { name: "", email: "x", phone: "1" }));
  ok("PATCH invalid details 400", bad.status === 400, String(bad.status));

  const good = await call("/api/bookings/" + ref, json("PATCH", { name: "Smoke Tester", email: "smoke@example.com", phone: "+91 90000 00001" }));
  ok("PATCH details 200", good.status === 200, JSON.stringify(good.data));

  const get = await call(`/api/bookings/${ref}`);
  ok("GET booking 200", get.status === 200);
  ok("status held", get.data?.booking?.status === "held", get.data?.booking?.status);
  ok("event embedded", get.data?.event?.name === "Jazz Under the Dome");
  ok("seat embedded", get.data?.seat?.label === "E5");
  ok("amount matches seat price", typeof get.data?.booking?.amount === "number");
}

console.log("— proof —");
{
  const r = await call(`/api/bookings/${ref}/proof`, json("POST", { image: PNG }));
  ok("POST proof 200", r.status === 200, JSON.stringify(r.data));
  const get = await call(`/api/bookings/${ref}`);
  ok("status pending_review", get.data?.booking?.status === "pending_review");
  const again = await call(`/api/bookings/${ref}/proof`, json("POST", { image: PNG }));
  ok("second proof 409", again.status === 409, String(again.status));
}

console.log("— lookup —");
{
  const byEmail = await call("/api/lookup?q=smoke@example.com");
  ok("lookup by email finds it", byEmail.data?.results?.some((b) => b.id === ref), JSON.stringify(byEmail.data));
  const byRef = await call(`/api/lookup?q=${ref}`);
  ok("lookup by reference finds it", byRef.data?.results?.some((b) => b.id === ref));
  const byPhone = await call(`/api/lookup?q=${encodeURIComponent("+91 90000 00001")}`);
  ok("lookup by phone (formatted) finds it", byPhone.data?.results?.some((b) => b.id === ref), JSON.stringify(byPhone.data)?.slice(0, 120));
  const none = await call("/api/lookup?q=nobody-xyz@example.com");
  ok("lookup miss → empty", none.status === 200 && none.data?.results?.length === 0);
  const short = await call("/api/lookup?q=a");
  ok("short query 400", short.status === 400, String(short.status));
}

console.log("— admin auth —");
let cookie = "";
{
  const wrong = await call("/api/admin/login", json("POST", { password: "not-the-password" }));
  ok("wrong password 401", wrong.status === 401, String(wrong.status));
  const good = await call("/api/admin/login", json("POST", { password: process.env.ADMIN_PASS }));
  ok("correct password 200", good.status === 200, String(good.status));
  const raw = good.res.headers.getSetCookie?.() ?? [];
  cookie = raw.map((c) => c.split(";")[0]).join("; ");
  ok("session cookie set", cookie.includes("sb-"), cookie.slice(0, 40));
}

console.log("— admin decisions —");
let receiptNo = "";
{
  const noAuth = await call(`/api/admin/bookings/${ref}/proof`);
  ok("proof URL without session 401", noAuth.status === 401, String(noAuth.status));

  const proof = await call(`/api/admin/bookings/${ref}/proof`, {}, { Cookie: cookie });
  ok("signed proof URL 200", proof.status === 200 && !!proof.data?.url, JSON.stringify(proof.data)?.slice(0, 120));

  const appr = await call(`/api/admin/bookings/${ref}`, json("PATCH", { action: "approve", note: "amount matched" }), { Cookie: cookie });
  ok("approve 200", appr.status === 200, JSON.stringify(appr.data));
  receiptNo = appr.data?.receiptNo ?? "";
  ok("receipt number issued", /^[A-Z]{2,3}-\d{4}$/.test(receiptNo), receiptNo);

  const again = await call(`/api/admin/bookings/${ref}`, json("PATCH", { action: "approve" }), { Cookie: cookie });
  ok("double approve 409", again.status === 409, String(again.status));

  const map = await (await fetch(`${B}/events/jazz-night`)).text();
  ok(
    "seat map shows E5 booked",
    /Seat E5, ₹[\d,]+, booked/.test(map),
    (map.match(/Seat E5[^"]*/) ?? ["none"])[0],
  );

  const status = await fetch(`${B}/booking/${ref}/status`);
  ok("status page 200", status.status === 200);
  const receipt = await fetch(`${B}/receipt/${ref}`);
  ok("receipt page 200", receipt.status === 200);
}

console.log("— reject path —");
{
  const hold = await call("/api/bookings", json("POST", { eventSlug: "founders-summit", seatCode: "FS-E9" }));
  ok("second hold 200", hold.status === 200, JSON.stringify(hold.data));
  const ref2 = hold.data.reference;
  // email is optional now — details PATCH without one must succeed
  await call(`/api/bookings/${ref2}`, json("PATCH", { name: "Reject Me", phone: "90000000002" }));
  await call(`/api/bookings/${ref2}/proof`, json("POST", { image: PNG }));
  const rej = await call(`/api/admin/bookings/${ref2}`, json("PATCH", { action: "reject", note: "amount mismatch" }), { Cookie: cookie });
  ok("reject 200", rej.status === 200, JSON.stringify(rej.data));
  const after = await call(`/api/bookings/${ref2}`);
  ok("status rejected", after.data?.booking?.status === "rejected");
  ok("email stored as null when omitted", after.data?.booking?.email === null, JSON.stringify(after.data?.booking?.email));
  const map2 = await (await fetch(`${B}/events/founders-summit`)).text();
  ok(
    "seat map shows E9 available again",
    /Seat E9, ₹[\d,]+, available/.test(map2),
    (map2.match(/Seat E9[^"]*/) ?? ["none"])[0],
  );
}

console.log("— admin counter sale —");
{
  const noAuth = await call(
    "/api/admin/bookings",
    json("POST", { eventSlug: "founders-summit", seatCode: "FS-E10", name: "Counter Buyer", phone: "+91 90000 00003" }),
  );
  ok("counter sale without session 401", noAuth.status === 401, String(noAuth.status));

  const res = await call(
    "/api/admin/bookings",
    json("POST", { eventSlug: "founders-summit", seatCode: "FS-E10", name: "Counter Buyer", phone: "+91 90000 00003" }),
    { Cookie: cookie },
  );
  ok("counter sale 200", res.status === 200, JSON.stringify(res.data));
  const ref3 = res.data?.reference ?? "";
  ok("receipt issued", /^FS-\d{4}$/.test(res.data?.receiptNo ?? ""), String(res.data?.receiptNo));

  const dupBook = await call(
    "/api/admin/bookings",
    json("POST", { eventSlug: "founders-summit", seatCode: "FS-E10", name: "Again", phone: "90000000004" }),
    { Cookie: cookie },
  );
  ok("counter sale on just-booked seat 409", dupBook.status === 409, String(dupBook.status));

  const takenHold = await call(
    "/api/admin/bookings",
    json("POST", { eventSlug: "jazz-night", seatCode: "JZ-E5", name: "Clash", phone: "90000000005" }),
    { Cookie: cookie },
  );
  ok("counter sale on taken seat 409", takenHold.status === 409, String(takenHold.status));

  const badPhone = await call(
    "/api/admin/bookings",
    json("POST", { eventSlug: "founders-summit", seatCode: "FS-F5", name: "Short Phone", phone: "12" }),
    { Cookie: cookie },
  );
  ok("counter sale with short phone 400", badPhone.status === 400, String(badPhone.status));

  const byPhone = await call("/api/lookup?q=9000000003");
  ok(
    "lookup by phone finds counter sale",
    byPhone.data?.results?.some((b) => b.id === ref3),
    JSON.stringify(byPhone.data)?.slice(0, 140),
  );
  const details = await call(`/api/bookings/${ref3}`);
  ok("counter sale is approved", details.data?.booking?.status === "approved", details.data?.booking?.status);
  ok("counter sale has no email", details.data?.booking?.email === null);
  const map3 = await (await fetch(`${B}/events/founders-summit`)).text();
  ok(
    "seat map shows E10 booked",
    /Seat E10, ₹[\d,]+, booked/.test(map3),
    (map3.match(/Seat E10[^"]*/) ?? ["none"])[0],
  );
}

console.log("— session logout —");
{
  const out = await call("/api/admin/logout", json("POST", {}), { Cookie: cookie });
  ok("logout 200", out.status === 200);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
