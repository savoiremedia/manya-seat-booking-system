import { NextResponse } from "next/server";
import { db, isAdmin } from "@/lib/supabase/server";
import { broadcastAdminQueue, broadcastStallChange } from "@/lib/supabase/broadcast";

type Params = { params: Promise<{ id: string }> };

async function guard(): Promise<NextResponse | null> {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}

/** Notify stall-map + admin-queue subscribers that this booking moved. */
async function ping(reference: string): Promise<void> {
  const { data } = await db()
    .from("bookings")
    .select("event_id")
    .eq("reference", reference)
    .maybeSingle();
  if (data?.event_id) await broadcastStallChange(data.event_id as string);
  await broadcastAdminQueue();
}

/** Approve (issue receipt) or reject a booking in the review queue. */
export async function PATCH(req: Request, { params }: Params) {
  const denied = await guard();
  if (denied) return denied;

  const { id } = await params;
  let body: { action?: string; note?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }

  const note = body.note?.trim() || null;

  if (body.action === "approve") {
    const { data, error } = await db().rpc("approve_booking", {
      p_reference: id,
    });
    if (error) {
      const msg = error.message ?? "";
      const status = msg.includes("booking_not_pending") ? 409 : 500;
      return NextResponse.json({ error: msg || "approve_failed" }, { status });
    }
    if (note) {
      await db()
        .from("bookings")
        .update({ decision_note: note })
        .eq("reference", id);
    }
    const row = data as { receipt_no: string | null };
    await ping(id);
    return NextResponse.json({ ok: true, receiptNo: row.receipt_no });
  }

  if (body.action === "reject") {
    const { data, error } = await db().rpc("reject_booking", {
      p_reference: id,
    });
    if (error) {
      const msg = error.message ?? "";
      const status = msg.includes("booking_not_pending") ? 409 : 500;
      return NextResponse.json({ error: msg || "reject_failed" }, { status });
    }
    if (note) {
      await db()
        .from("bookings")
        .update({ decision_note: note })
        .eq("reference", id);
    }
    await ping(id);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}

/** Delete a booking and free its tables (app path — the DB trigger covers
    direct table-editor deletes too). */
export async function DELETE(req: Request, { params }: Params) {
  const denied = await guard();
  if (denied) return denied;

  const { id } = await params;
  const { error } = await db().rpc("delete_booking", { p_reference: id });
  if (error) {
    const msg = error.message ?? "";
    const status = msg.includes("booking_not_found") ? 404 : 500;
    return NextResponse.json({ error: msg || "delete_failed" }, { status });
  }
  await ping(id);
  return NextResponse.json({ ok: true });
}
