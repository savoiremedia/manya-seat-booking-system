import { NextResponse } from "next/server";
import { db, isAdmin } from "@/lib/supabase/server";
import { broadcastAdminQueue, broadcastSeatChange } from "@/lib/supabase/broadcast";

const MAX_SEATS = 5;

/** Book 1..5 seats directly from the admin side — inserts an already-approved
 *  booking (counter sale) and flips the seats green, atomically. */
export async function POST(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: {
    eventSlug?: string;
    seatCodes?: string[];
    name?: string;
    email?: string;
    phone?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }

  const eventSlug = body.eventSlug?.trim() ?? "";
  const seatCodes = Array.isArray(body.seatCodes)
    ? [...new Set(body.seatCodes.map((c) => String(c).trim()).filter(Boolean))]
    : [];
  const name = body.name?.trim() ?? "";
  const email = body.email?.trim() || null; // optional
  const phone = (body.phone?.trim() ?? "").replace(/\D/g, ""); // digits only

  if (
    !eventSlug ||
    seatCodes.length === 0 ||
    !name ||
    (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
    phone.length < 10
  ) {
    return NextResponse.json({ error: "invalid_details" }, { status: 400 });
  }
  if (seatCodes.length > MAX_SEATS) {
    return NextResponse.json(
      { error: "too_many_seats", max: MAX_SEATS },
      { status: 400 },
    );
  }

  const { data, error } = await db().rpc("admin_book_seats", {
    p_event_slug: eventSlug,
    p_seat_codes: seatCodes,
    p_name: name,
    p_email: email ?? "",
    p_phone: phone,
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
    return NextResponse.json(
      { error: msg || "admin_book_failed" },
      { status: 500 },
    );
  }

  const row = data as {
    reference: string;
    receipt_no: string | null;
    amount: number;
    event_id: string;
  };
  await broadcastSeatChange(row.event_id);
  await broadcastAdminQueue();
  return NextResponse.json({
    ok: true,
    reference: row.reference,
    receiptNo: row.receipt_no,
    amount: row.amount,
  });
}
