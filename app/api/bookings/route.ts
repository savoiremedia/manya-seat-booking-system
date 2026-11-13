import { NextResponse } from "next/server";
import { db } from "@/lib/supabase/server";
import { broadcastSeatChange } from "@/lib/supabase/broadcast";

const MAX_SEATS = 5;

/** Create one 15-minute hold for 1..5 seats — all-or-nothing (atomic). */
export async function POST(req: Request) {
  let body: { eventSlug?: string; seatCodes?: string[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }
  const { eventSlug } = body;
  const seatCodes = Array.isArray(body.seatCodes)
    ? [...new Set(body.seatCodes.map((c) => String(c).trim()).filter(Boolean))]
    : [];
  if (!eventSlug || seatCodes.length === 0) {
    return NextResponse.json({ error: "missing_fields" }, { status: 400 });
  }
  if (seatCodes.length > MAX_SEATS) {
    return NextResponse.json({ error: "too_many_seats", max: MAX_SEATS }, { status: 400 });
  }

  const { data, error } = await db().rpc("hold_seats", {
    p_event_slug: eventSlug,
    p_seat_codes: seatCodes,
    p_name: "",
    p_email: "",
    p_phone: "",
  });

  if (error) {
    const msg = error.message ?? "";
    if (msg.includes("too_many_seats")) {
      return NextResponse.json({ error: "too_many_seats", max: MAX_SEATS }, { status: 400 });
    }
    if (msg.includes("seat_unavailable")) {
      return NextResponse.json(
        { error: "seat_unavailable", seats: (error.details ?? "").split(",").filter(Boolean) },
        { status: 409 },
      );
    }
    if (msg.includes("seat_not_found")) {
      return NextResponse.json({ error: "seat_not_found" }, { status: 409 });
    }
    return NextResponse.json({ error: msg || "hold_failed" }, { status: 500 });
  }

  const row = data as {
    reference: string;
    expires_at: string;
    amount: number;
    event_id: string;
  };
  await broadcastSeatChange(row.event_id);
  return NextResponse.json({
    reference: row.reference,
    expiresAt: new Date(row.expires_at).getTime(),
    amount: row.amount,
  });
}
