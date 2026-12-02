import { NextResponse } from "next/server";
import { db, isAdmin } from "@/lib/supabase/server";

const BUCKET = "payment_screen_shot";
const MARKER_DIR = "remaining-paid";

type Params = { params: Promise<{ id: string }> };

async function guard(): Promise<NextResponse | null> {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}

/** Newest remaining-payment screenshot for one booking, as a signed URL. */
export async function GET(req: Request, { params }: Params) {
  const denied = await guard();
  if (denied) return denied;

  const { id } = await params;
  const { data: files, error } = await db()
    .storage.from(BUCKET)
    .list(`remaining/${id}`, {
      limit: 100,
      sortBy: { column: "created_at", order: "desc" },
    });
  if (error || !files || files.length === 0) {
    return NextResponse.json({ error: "no_image" }, { status: 404 });
  }

  const path = `remaining/${id}/${files[0].name}`;
  const { data: signed, error: signErr } = await db()
    .storage.from(BUCKET)
    .createSignedUrl(path, 60 * 5);
  if (signErr || !signed) {
    return NextResponse.json({ error: "sign_failed" }, { status: 502 });
  }

  // ?raw=1 lets the table use the route directly as an <img> src / link.
  if (new URL(req.url).searchParams.get("raw") === "1") {
    return NextResponse.redirect(signed.signedUrl);
  }

  return NextResponse.json({ url: signed.signedUrl });
}

/**
 * Admin marks the balance as received (or undoes it). State is a marker
 * file in Storage (`remaining-paid/{reference}.txt`) — no DB column.
 */
export async function POST(req: Request, { params }: Params) {
  const denied = await guard();
  if (denied) return denied;

  const { id } = await params;
  let body: { action?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }
  if (body.action !== "mark_paid" && body.action !== "unmark") {
    return NextResponse.json({ error: "unknown_action" }, { status: 400 });
  }

  const { data: booking } = await db()
    .from("bookings")
    .select("reference")
    .eq("reference", id)
    .maybeSingle();
  if (!booking) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const marker = `${MARKER_DIR}/${id}.txt`;
  if (body.action === "mark_paid") {
    const { error } = await db()
      .storage.from(BUCKET)
      .upload(marker, new Date().toISOString(), {
        contentType: "text/plain",
        upsert: true,
      });
    if (error) {
      return NextResponse.json({ error: "mark_failed" }, { status: 502 });
    }
  } else {
    await db().storage.from(BUCKET).remove([marker]);
  }

  return NextResponse.json({ ok: true, paid: body.action === "mark_paid" });
}
