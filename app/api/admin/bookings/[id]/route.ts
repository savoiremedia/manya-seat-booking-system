import { NextResponse } from "next/server";
import { db, isAdmin } from "@/lib/supabase/server";
import { junctionFor } from "@/lib/db";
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
  let body: {
    action?: string;
    note?: string;
    amount?: number;
    name?: string;
    phone?: string;
    firm_name?: string;
    product?: string;
  };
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
    const { error } = await db().rpc("reject_booking", {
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

  /**
   * Release seat: booking → 'rejected' with a "[released]" marker note,
   * its stalls go back to 'available'. The booking row is kept as history.
   * Uses only existing status values — no schema change.
   */
  if (body.action === "release") {
    const { data: booking } = await db()
      .from("bookings")
      .select("id, status, event:event_id(stall_table)")
      .eq("reference", id)
      .maybeSingle();
    if (!booking) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    const ACTIVE = ["held", "pending_review", "approved"];
    if (!ACTIVE.includes(booking.status)) {
      return NextResponse.json({ error: "not_active" }, { status: 409 });
    }

    // the booking's units live in one of the two catalogues
    const unitTable =
      (booking.event as { stall_table?: string } | null)?.stall_table ===
      "event2stall"
        ? "event2stall"
        : "stalls";
    const { junction, fk } = junctionFor(unitTable);

    const { data: junctionRows } = await db()
      .from(junction)
      .select(fk)
      .eq("booking_id", booking.id);
    const stallIds = (junctionRows ?? []).map((r) =>
      (r as Record<string, string>)[fk],
    );

    const finalNote = `[released] ${note ?? "Tables returned to the pool"}`;
    const { data: updated } = await db()
      .from("bookings")
      .update({
        status: "rejected",
        decision_note: finalNote,
        decided_at: new Date().toISOString(),
      })
      .eq("id", booking.id)
      .in("status", ACTIVE)
      .select("reference")
      .maybeSingle();
    if (!updated) {
      return NextResponse.json({ error: "not_active" }, { status: 409 });
    }

    await db()
      .from(junction)
      .update({ status: "rejected" })
      .eq("booking_id", booking.id);

    if (stallIds.length > 0) {
      await db()
        .from(unitTable)
        .update({ status: "available", hold_expires_at: null })
        .in("id", stallIds)
        .in("status", ["held", "booked"]);
    }

    await ping(id);
    return NextResponse.json({ ok: true, note: finalNote });
  }

  /** Admin edits the booking amount (whole rupees, 1 … 1,00,00,000). */
  if (body.action === "set_amount") {
    const amount = Number(body.amount);
    if (!Number.isInteger(amount) || amount < 1 || amount > 10_000_000) {
      return NextResponse.json({ error: "invalid_amount" }, { status: 400 });
    }
    const { data } = await db()
      .from("bookings")
      .update({ amount })
      .eq("reference", id)
      .select("reference")
      .maybeSingle();
    if (!data) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    await ping(id);
    return NextResponse.json({ ok: true, amount });
  }

  /**
   * Admin edits attendee details (name / phone / firm / product).
   * Only the fields present in the request body are written; blank
   * firm_name / product clear the column (→ NULL). Phone is stored as
   * digits only, matching the customer-facing booking flow.
   */
  if (body.action === "set_details") {
    const patch: Record<string, string | null> = {};
    if ("name" in body) {
      const name = body.name?.trim() ?? "";
      if (!name || name.length > 120) {
        return NextResponse.json({ error: "invalid_name" }, { status: 400 });
      }
      patch.name = name;
    }
    if ("phone" in body) {
      const phone = (body.phone?.trim() ?? "").replace(/\D/g, "");
      if (phone.length < 10 || phone.length > 15) {
        return NextResponse.json({ error: "invalid_phone" }, { status: 400 });
      }
      patch.phone = phone;
    }
    if ("firm_name" in body) {
      const firm = body.firm_name?.trim() || null;
      if (firm && firm.length > 160) {
        return NextResponse.json({ error: "invalid_firm_name" }, { status: 400 });
      }
      patch.firm_name = firm;
    }
    if ("product" in body) {
      const product = body.product?.trim() || null;
      if (product && product.length > 160) {
        return NextResponse.json({ error: "invalid_product" }, { status: 400 });
      }
      patch.product = product;
    }
    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "no_fields" }, { status: 400 });
    }
    const { data } = await db()
      .from("bookings")
      .update(patch)
      .eq("reference", id)
      .select("reference")
      .maybeSingle();
    if (!data) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    await ping(id);
    // return the normalized values so the client can mirror the DB exactly
    return NextResponse.json({ ok: true, booking: patch });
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
