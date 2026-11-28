import { NextResponse } from "next/server";
import { db } from "@/lib/supabase/server";
import { broadcastAdminQueue, broadcastStallChange } from "@/lib/supabase/broadcast";

const BUCKET = "payment_screen_shot";
const MAX_BYTES = 2 * 1024 * 1024; // bucket policy: 2 MB

type Params = { params: Promise<{ id: string }> };

/** Upload the UPI screenshot, then move the hold into the review queue. */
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

  // Reference must be a real held booking before we accept a file.
  const { data: booking } = await db()
    .from("bookings")
    .select("reference, status, event_id")
    .eq("reference", id)
    .maybeSingle();
  if (!booking || booking.status !== "held") {
    return NextResponse.json({ error: "not_held" }, { status: 409 });
  }

  const ext = m[1] === "jpeg" ? "jpg" : m[1];
  const path = `${id}-${Date.now()}.${ext}`;

  const up = await db().storage.from(BUCKET).upload(path, buf, {
    contentType: `image/${m[1] === "jpg" ? "jpeg" : m[1]}`,
    upsert: true,
  });
  if (up.error) {
    return NextResponse.json({ error: "upload_failed" }, { status: 502 });
  }

  const { error } = await db().rpc("submit_proof", {
    p_reference: id,
    p_path: up.data.path,
  });
  if (error) {
    return NextResponse.json({ error: error.message || "submit_failed" }, { status: 409 });
  }

  await broadcastStallChange(booking.event_id as string);
  await broadcastAdminQueue();

  return NextResponse.json({ ok: true });
}
