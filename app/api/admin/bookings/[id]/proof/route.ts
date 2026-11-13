import { NextResponse } from "next/server";
import { db, isAdmin } from "@/lib/supabase/server";

const BUCKET = "payment_screen_shot";
const SELECT =
  "*, event:event_id(slug, code, name, date), seat:seat_id(code, row, label, price)";

type Params = { params: Promise<{ id: string }> };

/** Admin-only signed URL so the review queue can show the real screenshot. */
export async function GET(_req: Request, { params }: Params) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const { data } = await db()
    .from("bookings")
    .select("screenshot_path")
    .eq("reference", id)
    .maybeSingle();

  const path = (data as { screenshot_path: string | null } | null)
    ?.screenshot_path;
  if (!path || path.startsWith("demo://")) {
    return NextResponse.json({ error: "no_image" }, { status: 404 });
  }

  const { data: signed, error } = await db()
    .storage.from(BUCKET)
    .createSignedUrl(path, 60 * 5);
  if (error || !signed) {
    return NextResponse.json({ error: "sign_failed" }, { status: 502 });
  }
  return NextResponse.json({ url: signed.signedUrl });
}
