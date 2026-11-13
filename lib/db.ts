import type {
  Booking,
  BookingStatus,
  EventDoc,
  Seat,
  SeatState,
} from "./types";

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
}

export interface SeatRow {
  id: string;
  event_id: string;
  code: string;
  row: string;
  label: string;
  price: number;
  status: "available" | "held" | "booked";
  hold_expires_at: string | null;
}

export interface BookingRow {
  id: string;
  reference: string;
  event_id: string;
  /** junction rows: booking_seats(seat:seat_id(...)) embed */
  booking_seats?: { seat: Partial<SeatRow> | null }[] | null;
  name: string;
  email: string | null;
  phone: string;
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

/** flatten the junction embed to the seats it points at (skip empties). */
export function seatsOf(r: BookingRow): Partial<SeatRow>[] {
  return (r.booking_seats ?? [])
    .map((bs) => bs.seat)
    .filter((s): s is Partial<SeatRow> => !!s)
    // stable, readable order for display
    .sort((a, b) => (a.code ?? "").localeCompare(b.code ?? ""));
}

/* ── mappers: DB rows → the app's existing shapes ──────────────────── */

const ms = (t: string | null | undefined): number | undefined =>
  t ? new Date(t).getTime() : undefined;

export function toEventDoc(r: EventRow, seats: SeatRow[]): EventDoc {
  const rows = [...new Set(seats.map((s) => s.row))].sort();
  const cols = Math.max(0, ...seats.map((s) => Number(s.label.replace(/\D/g, ""))));
  return {
    id: r.slug,
    code: r.code,
    name: r.name,
    tagline: r.tagline,
    date: r.date,
    time: r.time,
    venue: r.venue,
    city: r.city,
    rows,
    cols,
    upi: r.upi,
    payee: r.payee,
  };
}

export function toSeat(r: SeatRow): Seat {
  return {
    id: r.code,
    row: r.row,
    col: Number(r.label.replace(/\D/g, "")),
    label: r.label,
    price: r.price,
  };
}

/** A hold whose countdown ran out reads as free until the next sweep. */
export function seatState(r: SeatRow, now = Date.now()): SeatState {
  if (r.status === "booked") return "booked";
  if (r.status === "held") {
    if (r.hold_expires_at && new Date(r.hold_expires_at).getTime() < now) {
      return "available";
    }
    return "pending";
  }
  return "available";
}

export function deriveStates(
  rows: SeatRow[],
  now = Date.now(),
): Record<string, SeatState> {
  return Object.fromEntries(rows.map((r) => [r.code, seatState(r, now)]));
}

export function toBooking(r: BookingRow): Booking {
  return {
    id: r.reference,
    eventId: r.event?.slug ?? "",
    seatCodes: seatsOf(r).map((s) => s.code ?? ""),
    name: r.name,
    email: r.email,
    phone: r.phone,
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

/** Seat + event labels lookup rows need for display. */
export interface LookupResult extends Booking {
  seatLabel: string;
  seatRow: string;
  eventName: string;
  eventDate: string;
}

export function toLookupResult(r: BookingRow): LookupResult {
  const seats = seatsOf(r);
  const join = (pick: (s: Partial<SeatRow>) => string | undefined) =>
    seats
      .map((s) => pick(s))
      .filter(Boolean)
      .join(", ");
  return {
    ...toBooking(r),
    seatLabel: join((s) => s.label) || "—",
    seatRow: join((s) => s.row) || "—",
    eventName: r.event?.name ?? "—",
    eventDate: r.event?.date ?? "—",
  };
}
