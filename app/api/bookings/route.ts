import { NextResponse } from "next/server";
import { db } from "@/lib/supabase/server";
import { broadcastSeatChange } from "@/lib/supabase/broadcast";

/** Create a 15-minute hold on a seat (atomic — one user wins). */
export async function POST(req: Request) {
  let body: { eventSlug?: string; seatCode?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }
  const { eventSlug, seatCode } = body;
  if (!eventSlug || !seatCode) {
    return NextResponse.json({ error: "missing_fields" }, { status: 400 });
  }

  const { data, error } = await db().rpc("hold_seat", {
    p_event_slug: eventSlug,
    p_seat_code: seatCode,
    p_name: "",
    p_email: "",
    p_phone: "",
  });

  if (error) {
    const msg = error.message ?? "";
    if (msg.includes("seat_unavailable") || msg.includes("seat_not_found")) {
      return NextResponse.json({ error: msg }, { status: 409 });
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
