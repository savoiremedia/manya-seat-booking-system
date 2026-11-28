import { NextResponse } from "next/server";
import { db, isAdmin } from "@/lib/supabase/server";
import { QR_BUCKET } from "@/lib/payment-qr";

const MAX_BYTES = 2 * 1024 * 1024; // bucket policy: 2 MB

/** List the events with their current payment QR (admin only). */
export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { data, error } = await db()
    .from("event")
    .select("id, slug, name, qr_image_path")
    .order("id");
  if (error) {
    return NextResponse.json({ error: "events_unavailable" }, { status: 500 });
  }

  return NextResponse.json({ events: data ?? [] });
}

/** Upload the payment QR for one event (admin only). */
export async function POST(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { eventId?: string; image?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }

  const eventId = (body.eventId ?? "").trim();
  if (!eventId) {
    return NextResponse.json({ error: "invalid_event" }, { status: 400 });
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

  const { data: ev } = await db()
    .from("event")
    .select("id, qr_image_path")
    .eq("id", eventId)
    .maybeSingle();
  if (!ev) {
    return NextResponse.json({ error: "event_not_found" }, { status: 404 });
  }

  const ext = m[1] === "jpeg" ? "jpg" : m[1];
  const path = `event-${eventId}-${Date.now()}.${ext}`;

  const up = await db().storage.from(QR_BUCKET).upload(path, buf, {
    contentType: `image/${m[1] === "jpg" ? "jpeg" : m[1]}`,
    upsert: true,
  });
  if (up.error) {
    return NextResponse.json({ error: "upload_failed" }, { status: 502 });
  }

  const { error: updateError } = await db()
    .from("event")
    .update({ qr_image_path: path })
    .eq("id", eventId);
  if (updateError) {
    await db().storage.from(QR_BUCKET).remove([path]);
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }

  // the replaced image is no longer needed
  const oldPath = (ev as { qr_image_path?: string | null }).qr_image_path;
  if (oldPath && oldPath !== path) {
    await db().storage.from(QR_BUCKET).remove([oldPath]);
  }

  return NextResponse.json({ ok: true, path });
}

/** Drop the custom QR for one event — the generated UPI QR comes back. */
export async function DELETE(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const eventId = new URL(req.url).searchParams.get("eventId")?.trim() ?? "";
  if (!eventId) {
    return NextResponse.json({ error: "invalid_event" }, { status: 400 });
  }

  const { data: ev } = await db()
    .from("event")
    .select("id, qr_image_path")
    .eq("id", eventId)
    .maybeSingle();
  if (!ev) {
    return NextResponse.json({ error: "event_not_found" }, { status: 404 });
  }

  await db().from("event").update({ qr_image_path: null }).eq("id", eventId);

  const oldPath = (ev as { qr_image_path?: string | null }).qr_image_path;
  if (oldPath) {
    await db().storage.from(QR_BUCKET).remove([oldPath]);
  }

  return NextResponse.json({ ok: true });
}
