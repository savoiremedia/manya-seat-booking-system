import { NextResponse } from "next/server";
import { db, isAdmin } from "@/lib/supabase/server";
import { broadcastAdminQueue, broadcastSeatChange } from "@/lib/supabase/broadcast";

/** Book a seat directly from the admin side — inserts an already-approved
 *  booking (counter sale) and flips the seat green, atomically. */
export async function POST(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: {
    eventSlug?: string;
    seatCode?: string;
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
  const seatCode = body.seatCode?.trim() ?? "";
  const name = body.name?.trim() ?? "";
  const email = body.email?.trim() || null; // optional
  const phone = (body.phone?.trim() ?? "").replace(/\D/g, ""); // digits only

  if (
    !eventSlug ||
    !seatCode ||
    !name ||
    (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
    phone.length < 10
  ) {
    return NextResponse.json({ error: "invalid_details" }, { status: 400 });
  }

  const { data, error } = await db().rpc("admin_book_seat", {
    p_event_slug: eventSlug,
    p_seat_code: seatCode,
    p_name: name,
    p_email: email ?? "",
    p_phone: phone,
  });

  if (error) {
    const msg = error.message ?? "";
    if (msg.includes("seat_unavailable") || msg.includes("seat_not_found")) {
      return NextResponse.json({ error: msg }, { status: 409 });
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
