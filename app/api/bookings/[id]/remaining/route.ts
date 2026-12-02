import { NextResponse } from "next/server";
import { db } from "@/lib/supabase/server";

const BUCKET = "payment_screen_shot";
const MAX_BYTES = 2 * 1024 * 1024; // bucket policy: 2 MB

type Params = { params: Promise<{ id: string }> };

/**
 * Customer uploads the remaining-payment screenshot for an *approved*
 * booking. The file lives in Storage only (`remaining/{reference}/…`) —
 * no DB column, no migration. Admin sees it via the remaining routes.
 */
export async function POST(req: Request, { params }: Params) {
  const { id } = await params;

  let body: { image?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }

  const dataUrl = body.image ?? "";
  const m = /^data:image\/(png|jpe?g|webp);base64,(.+)$/.exec(dataUrl);
  if (!m) {
    return NextResponse.json({ error: "invalid_image" }, { status: 400 });
  }

  const buf = Buffer.from(m[2], "base64");
  if (buf.length === 0 || buf.length > MAX_BYTES) {
    return NextResponse.json({ error: "image_too_large" }, { status: 413 });
  }

  const { data: booking } = await db()
    .from("bookings")
    .select("status")
    .eq("reference", id)
    .maybeSingle();
  if (!booking) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (booking.status !== "approved") {
    return NextResponse.json({ error: "not_approved" }, { status: 409 });
  }

  const ext = m[1] === "jpeg" ? "jpg" : m[1] === "webp" ? "webp" : "png";
  const path = `remaining/${id}/${Date.now()}.${ext}`;
  const { error } = await db()
    .storage.from(BUCKET)
    .upload(path, buf, { contentType: `image/${m[1]}`, upsert: false });
  if (error) {
    return NextResponse.json({ error: "upload_failed" }, { status: 502 });
  }

  return NextResponse.json({ ok: true });
}
