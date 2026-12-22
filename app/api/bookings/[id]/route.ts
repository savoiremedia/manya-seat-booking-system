import { NextResponse } from "next/server";
import { db } from "@/lib/supabase/server";
import { broadcastStallChange } from "@/lib/supabase/broadcast";
import {
  toBooking,
  toEventDoc,
  toStall,
  stallsOf,
  type BookingRow,
  type EventRow,
  type StallRow,
} from "@/lib/db";

const SELECT =
  "*, event:event_id(slug, code, name, tagline, date, time, venue, city, upi, payee, status, qr_image_path), booking_stalls(stall:stall_id(code, row, label, price, status, hold_expires_at, tables)), booking_event2stall(stall:event2stall_id(code, row, label, price, status, hold_expires_at, tables))";

const BUCKET = "payment_screen_shot";

type Params = { params: Promise<{ id: string }> };

/** Remaining-payment state for approved bookings (Storage-only, read-only). */
async function remainingState(reference: string): Promise<{
  uploaded: boolean;
  paid: boolean;
} | null> {
  const [files, markers] = await Promise.all([
    db().storage.from(BUCKET).list(`remaining/${reference}`, { limit: 1 }),
    db().storage.from(BUCKET).list("remaining-paid", { limit: 1000 }),
  ]);
  return {
    uploaded: (files.data ?? []).length > 0,
    paid: (markers.data ?? []).some((m) => m.name === `${reference}.txt`),
  };
}

/** Public status-page fetch: booking + event + stalls for one reference. */
export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  const { data, error } = await db()
    .from("bookings")
    .select(SELECT)
    .eq("reference", id)
    .maybeSingle();

  if (error || !data || !data.event || !Array.isArray(data.booking_stalls)) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const row = data as unknown as BookingRow;
  const stalls = stallsOf(row) as StallRow[];
  if (stalls.length === 0) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({
    booking: toBooking(row),
    event: toEventDoc(row.event as EventRow, stalls),
    stalls: stalls.map(toStall),
    remaining:
      row.status === "approved" ? await remainingState(id) : null,
  });
}

/** Attach attendee details to a hold before payment. */
export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  let body: {
    name?: string;
    email?: string;
    phone?: string;
    firmName?: string;
    product?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }
  const name = body.name?.trim() ?? "";
  const email = body.email?.trim() || null;      // optional
  const phone = (body.phone?.trim() ?? "").replace(/\D/g, "");   // store digits only
  const firmName = body.firmName?.trim() || null;
  const product = body.product?.trim() || null;
  if (
    !name ||
    (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
    phone.length < 10
  ) {
    return NextResponse.json({ error: "invalid_details" }, { status: 400 });
  }

  const { data, error } = await db()
    .from("bookings")
    .update({ name, email, phone, firm_name: firmName, product })
    .eq("reference", id)
    .eq("status", "held")
    .gte("expires_at", new Date().toISOString())
    .select("reference")
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ error: "not_held" }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

/** Release a hold early (the "Release table" button). */
export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  // grab the event before the status flip so clients can be pinged
  const { data: bk } = await db()
    .from("bookings")
    .select("event_id")
    .eq("reference", id)
    .maybeSingle();
  const { data } = await db()
    .from("bookings")
    .update({ status: "expired" })
    .eq("reference", id)
    .eq("status", "held")
    .select("reference")
    .maybeSingle();

  if (data) {
    // frees any table whose only active booking just expired
    await db().rpc("expire_stale_holds");
    if (bk?.event_id) await broadcastStallChange(bk.event_id as string);
  }
  return NextResponse.json({ ok: true });
}
