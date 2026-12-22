import type {
  Booking,
  BookingStatus,
  EventDoc,
  Stall,
  StallState,
} from "./types";
import { qrPublicUrl } from "./payment-qr";

/* ── raw rows (PostgREST, with embeds) ─────────────────────────────── */

export interface EventRow {
  id: string;
  slug: string;
  code: string;
  name: string;
  tagline: string;
  date: string;
  time: string;
  venue: string;
  city: string;
  upi: string;
  payee: string;
  status: string;
  stall_pricing: Record<string, number> | null;
  /** floor plan style — "grid" (default) or "hall" */
  floor_plan?: string | null;
  /** which table this event's units live in — "stalls" (default) or "event2stall" */
  stall_table?: string | null;
  /** admin-uploaded payment QR (storage path) — falls back to the generated UPI QR */
  qr_image_path?: string | null;
}

export interface StallRow {
  id: string;
  event_id: string;
  code: string;
  row: string;
  label: string;
  price: number;
  status: "available" | "held" | "booked";
  hold_expires_at: string | null;
  /** booth dimensions, e.g. "10 ft × 10 ft" */
  size?: string | null;
  /** floor / zone label, e.g. "T" or a hall zone (top, singles, …) */
  zone?: string | null;
  /** how many tables this unit contains (1..3) */
  tables?: number | null;
}

export interface BookingRow {
  id: string;
  reference: string;
  event_id: string;
  /** junction rows: booking_stalls(stall:stall_id(...)) embed */
  booking_stalls?: { stall: Partial<StallRow> | null }[] | null;
  /** parallel junction for events whose units live in `event2stall` */
  booking_event2stall?: { stall: Partial<StallRow> | null }[] | null;
  name: string;
  email: string | null;
  phone: string;
  firm_name: string | null;
  product: string | null;
  amount: number;
  status: BookingStatus;
  created_at: string;
  expires_at: string | null;
  submitted_at: string | null;
  decided_at: string | null;
  email_sent_at: string | null;
  screenshot_path: string | null;
  receipt_no: string | null;
  decision_note: string | null;
  event?: Partial<EventRow> | null;
}

/** flatten the junction embed to the stalls it points at (skip empties).
 *  A booking lives in exactly one catalogue, so one of the two embeds is
 *  always empty — merging keeps every read path catalogue-agnostic. */
export function stallsOf(r: BookingRow): Partial<StallRow>[] {
  return [...(r.booking_stalls ?? []), ...(r.booking_event2stall ?? [])]
    .map((bs) => bs.stall)
    .filter((s): s is Partial<StallRow> => !!s)
    // stable, readable order for display
    .sort((a, b) => (a.code ?? "").localeCompare(b.code ?? ""));
}

/* ── catalogue dispatch: which table holds an event's units ─────────── */

export type StallTable = "stalls" | "event2stall";

/** event.stall_table → the table name (anything unknown falls back to `stalls`). */
export function stallTableOf(
  ev: { stall_table?: string | null } | null | undefined,
): StallTable {
  return ev?.stall_table === "event2stall" ? "event2stall" : "stalls";
}

/** junction table + FK column that pairs with a unit table. */
export function junctionFor(table: StallTable): {
  junction: "booking_stalls" | "booking_event2stall";
  fk: "stall_id" | "event2stall_id";
} {
  return table === "event2stall"
    ? { junction: "booking_event2stall", fk: "event2stall_id" }
    : { junction: "booking_stalls", fk: "stall_id" };
}

/* ── mappers: DB rows → the app's existing shapes ──────────────────── */

const ms = (t: string | null | undefined): number | undefined =>
  t ? new Date(t).getTime() : undefined;

export function toEventDoc(r: EventRow, stalls: StallRow[]): EventDoc {
  return {
    id: r.slug,
    code: r.code,
    name: r.name,
    tagline: r.tagline,
    date: r.date,
    time: r.time,
    venue: r.venue,
    city: r.city,
    upi: r.upi,
    payee: r.payee,
    qrImage: qrPublicUrl(r.qr_image_path) ?? undefined,
    stallPricing: r.stall_pricing ?? undefined,
    floorPlan: r.floor_plan ?? undefined,
    stallTable: r.stall_table ?? undefined,
  };
}

export function toStall(r: StallRow): Stall {
  return {
    id: r.code,
    row: r.row,
    number: Number(r.label.replace(/\D/g, "")) || Number(r.code.replace(/\D/g, "")),
    label: r.label,
    price: r.price,
    size: r.size ?? "10 ft × 10 ft",
    zone: r.zone ?? undefined,
    tables: r.tables ?? 1,
  };
}

/** A hold whose countdown ran out reads as free until the next sweep. */
export function stallState(r: StallRow, now = Date.now()): StallState {
  if (r.status === "booked") return "booked";
  if (r.status === "held") {
    if (r.hold_expires_at && new Date(r.hold_expires_at).getTime() < now) {
      return "available";
    }
    return "pending";
  }
  return "available";
}

export function deriveStallStates(
  rows: StallRow[],
  now = Date.now(),
): Record<string, StallState> {
  return Object.fromEntries(rows.map((r) => [r.code, stallState(r, now)]));
}

export function toBooking(r: BookingRow): Booking {
  return {
    id: r.reference,
    eventId: r.event?.slug ?? "",
    stallCodes: stallsOf(r).map((s) => s.code ?? ""),
    name: r.name,
    email: r.email,
    phone: r.phone,
    firmName: r.firm_name ?? undefined,
    product: r.product ?? undefined,
    amount: r.amount,
    status: r.status,
    createdAt: ms(r.created_at) ?? 0,
    expiresAt: ms(r.expires_at) ?? 0,
    screenshot: r.screenshot_path ?? undefined,
    submittedAt: ms(r.submitted_at),
    receiptNo: r.receipt_no ?? undefined,
    decidedAt: ms(r.decided_at),
    decisionNote: r.decision_note ?? undefined,
    emailSentAt: ms(r.email_sent_at),
  };
}

/** Stall + event labels lookup rows need for display. */
export interface LookupResult extends Booking {
  stallLabel: string;
  stallRow: string;
  eventName: string;
  eventDate: string;
  /** package total = Σ stall prices — used to show a "pay remaining" CTA */
  total: number;
}

export function toLookupResult(r: BookingRow): LookupResult {
  const stalls = stallsOf(r);
  const join = (pick: (s: Partial<StallRow>) => string | undefined) =>
    stalls
      .map((s) => pick(s))
      .filter(Boolean)
      .join(", ");
  return {
    ...toBooking(r),
    stallLabel: join((s) => s.label) || "—",
    stallRow: join((s) => s.row) || "—",
    eventName: r.event?.name ?? "—",
    eventDate: r.event?.date ?? "—",
    total: stalls.reduce((n, s) => n + (s.price ?? 0), 0),
  };
}
