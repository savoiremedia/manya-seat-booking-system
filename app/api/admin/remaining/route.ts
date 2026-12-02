import { NextResponse } from "next/server";
import { db, isAdmin } from "@/lib/supabase/server";

const BUCKET = "payment_screen_shot";

/**
 * One-shot map of remaining-payment state for every booking: which have a
 * screenshot folder and which have the "paid" marker. State lives in
 * Storage paths, not columns — this is a pure read.
 */
export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const [folders, markers] = await Promise.all([
    db().storage.from(BUCKET).list("remaining", { limit: 1000 }),
    db().storage.from(BUCKET).list("remaining-paid", { limit: 1000 }),
  ]);

  return NextResponse.json({
    uploaded: (folders.data ?? []).map((f) => f.name),
    paid: (markers.data ?? []).map((f) => f.name.replace(/\.txt$/, "")),
  });
}
