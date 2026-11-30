import { NextResponse } from "next/server";
import { db, isAdmin } from "@/lib/supabase/server";
import { broadcastAdminQueue, broadcastStallChange } from "@/lib/supabase/broadcast";

/** Book any number of tables directly from the admin side — inserts an already-approved
 *  booking (counter sale) and flips the tables green, atomically. */
export async function POST(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: {
    eventSlug?: string;
    stallCodes?: string[];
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

  const eventSlug = body.eventSlug?.trim() ?? "";
  const stallCodes = Array.isArray(body.stallCodes)
    ? [...new Set(body.stallCodes.map((c) => String(c).trim()).filter(Boolean))]
    : [];
  const name = body.name?.trim() ?? "";
  const email = body.email?.trim() || null; // optional
  const phone = (body.phone?.trim() ?? "").replace(/\D/g, ""); // digits only
  const firmName = body.firmName?.trim() ?? "";
  const product = body.product?.trim() ?? "";

  if (
    !eventSlug ||
    stallCodes.length === 0 ||
    !name ||
    !firmName ||
    !product ||
    (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
    phone.length < 10
  ) {
    return NextResponse.json({ error: "invalid_details" }, { status: 400 });
  }

  const { data, error } = await db().rpc("admin_book_stalls", {
    p_event_slug: eventSlug,
    p_stall_codes: stallCodes,
    p_name: name,
    p_email: email ?? "",
    p_phone: phone,
    p_firm_name: firmName,
    p_product: product,
  });

  if (error) {
    const msg = error.message ?? "";
    if (msg.includes("stall_unavailable")) {
      return NextResponse.json(
        {
          error: "stall_unavailable",
          stalls: (error.details ?? "").split(",").filter(Boolean),
        },
        { status: 409 },
      );
    }
    if (msg.includes("stall_not_found")) {
      return NextResponse.json({ error: "stall_not_found" }, { status: 409 });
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
  await broadcastStallChange(row.event_id);
  await broadcastAdminQueue();
  return NextResponse.json({
    ok: true,
    reference: row.reference,
    receiptNo: row.receipt_no,
    amount: row.amount,
  });
}

/** Clear ALL bookings (admin bulk wipe) — releases every table back on sale. */
export async function DELETE() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { data, error } = await db().rpc("clear_bookings", { p_event_id: null });
  if (error) {
    const msg = error.message ?? "";
    return NextResponse.json({ error: msg || "clear_failed" }, { status: 500 });
  }

  // tell every live stall map + the review queue to re-pull
  const { data: events } = await db().from("event").select("id");
  for (const e of (events ?? []) as { id: string }[]) {
    await broadcastStallChange(e.id);
  }
  await broadcastAdminQueue();

  return NextResponse.json({ ok: true, cleared: data });
}
