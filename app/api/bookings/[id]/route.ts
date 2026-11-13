import { NextResponse } from "next/server";
import { db } from "@/lib/supabase/server";
import { broadcastSeatChange } from "@/lib/supabase/broadcast";
import {
  toBooking,
  toEventDoc,
  toSeat,
  seatsOf,
  type BookingRow,
  type EventRow,
  type SeatRow,
} from "@/lib/db";

const SELECT =
  "*, event:event_id(slug, code, name, tagline, date, time, venue, city, upi, payee, status), booking_seats(seat:seat_id(code, row, label, price, status, hold_expires_at))";

type Params = { params: Promise<{ id: string }> };

/** Public status-page fetch: booking + event + seat for one reference. */
export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  const { data, error } = await db()
    .from("bookings")
    .select(SELECT)
    .eq("reference", id)
    .maybeSingle();

  if (error || !data || !data.event || !Array.isArray(data.booking_seats)) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const row = data as unknown as BookingRow;
  const seats = seatsOf(row) as SeatRow[];
  if (seats.length === 0) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({
    booking: toBooking(row),
    event: toEventDoc(row.event as EventRow, seats),
    seats: seats.map(toSeat),
  });
}

/** Attach attendee details to a hold before payment. */
export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  let body: { name?: string; email?: string; phone?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }
  const name = body.name?.trim() ?? "";
  const email = body.email?.trim() || null;      // optional
  const phone = (body.phone?.trim() ?? "").replace(/\D/g, "");   // store digits only
  if (
    !name ||
    (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
    phone.length < 10
  ) {
    return NextResponse.json({ error: "invalid_details" }, { status: 400 });
  }

  const { data, error } = await db()
    .from("bookings")
    .update({ name, email, phone })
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

/** Release a hold early (the "Release seat" button). */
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
    // frees any seat whose only active booking just expired
    await db().rpc("expire_stale_holds");
    if (bk?.event_id) await broadcastSeatChange(bk.event_id as string);
  }
  return NextResponse.json({ ok: true });
}
