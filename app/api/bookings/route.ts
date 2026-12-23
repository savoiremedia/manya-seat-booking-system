import { NextResponse } from "next/server";
import { db } from "@/lib/supabase/server";
import { broadcastStallChange } from "@/lib/supabase/broadcast";

/** Create one 15-minute hold for any number of tables — all-or-nothing (atomic).
 *  The amount is the sum of the selected units' prices. */
export async function POST(req: Request) {
  let body: {
    eventSlug?: string;
    stallCodes?: string[];
    name?: string;
    email?: string;
    phone?: string;
    firmName?: string;
    product?: string;
    paymentMode?: "advance" | "full";
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }
  const { eventSlug } = body;
  const stallCodes = Array.isArray(body.stallCodes)
    ? [...new Set(body.stallCodes.map((c) => String(c).trim()).filter(Boolean))]
    : [];
  if (!eventSlug || stallCodes.length === 0) {
    return NextResponse.json({ error: "missing_fields" }, { status: 400 });
  }

  const name = body.name?.trim() ?? "";
  const email = body.email?.trim() ?? "";
  const phone = (body.phone?.trim() ?? "").replace(/\D/g, "");
  const firmName = body.firmName?.trim() ?? "";
  const product = body.product?.trim() ?? "";

  if (
    !name ||
    !firmName ||
    !product ||
    (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
    phone.length < 10
  ) {
    return NextResponse.json({ error: "invalid_details" }, { status: 400 });
  }

  // Advance payment overrides the hold amount; full payment falls back to
  // stall-based pricing inside the hold RPC. Antillia (event2stall) charges
  // 15% of the selected stalls' total; every other event keeps ₹3,000 flat.
  const paymentMode = body.paymentMode ?? "full";
  let pAmount: number | null = null;
  if (paymentMode === "advance") {
    pAmount = 3000;
    const { data: ev } = await db()
      .from("event")
      .select("id, stall_table")
      .eq("slug", eventSlug)
      .maybeSingle();
    if (ev?.stall_table === "event2stall") {
      const { data: rows } = await db()
        .from("event2stall")
        .select("price")
        .eq("event_id", ev.id)
        .in("code", stallCodes);
      const total = (rows ?? []).reduce((s, r) => s + Number(r.price), 0);
      pAmount = Math.round(total * 0.50);
    }
  }

  const { data, error } = await db().rpc("hold_stalls", {
    p_event_slug: eventSlug,
    p_stall_codes: stallCodes,
    p_name: name,
    p_email: email,
    p_phone: phone,
    p_firm_name: firmName,
    p_product: product,
    p_amount: pAmount,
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
    return NextResponse.json({ error: msg || "hold_failed" }, { status: 500 });
  }

  const row = data as {
    reference: string;
    expires_at: string;
    amount: number;
    event_id: string;
  };
  await broadcastStallChange(row.event_id);
  return NextResponse.json({
    reference: row.reference,
    expiresAt: new Date(row.expires_at).getTime(),
    amount: row.amount,
  });
}
