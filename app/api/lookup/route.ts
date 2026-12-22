import { NextResponse } from "next/server";
import { db } from "@/lib/supabase/server";
import { toLookupResult } from "@/lib/db";

const SELECT =
  "*, event:event_id(slug, code, name, date), booking_stalls(stall:stall_id(code, row, label, price, tables)), booking_event2stall(stall:event2stall_id(code, row, label, price, tables))";

/** Find bookings by email, phone, or booking reference (public — no auth). */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 3) {
    return NextResponse.json({ error: "query_too_short" }, { status: 400 });
  }

  let query = db()
    .from("bookings")
    .select(SELECT)
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(20);

  const digits = q.replace(/\D/g, "");
  if (q.includes("@")) {
    query = query.ilike("email", q);
  } else if (digits.length >= 7) {
    // phones are stored digits-only
    query = query.ilike("phone", `%${digits}%`);
  } else {
    const ref = q.replace(/[^A-Za-z0-9-]/g, "").toUpperCase();
    query = query.eq("reference", ref);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: "lookup_failed" }, { status: 500 });
  }

  return NextResponse.json({
    results: (data as never[]).map((r) => toLookupResult(r as never)),
  });
}
