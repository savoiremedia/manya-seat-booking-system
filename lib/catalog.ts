import { db } from "./supabase/server";
import {
  seatState,
  toEventDoc,
  toSeat,
  type EventRow,
  type SeatRow,
} from "./db";
import type { EventDoc, Seat } from "./types";

/** One event with its seats, ready for pages (server) or the UI (client). */
export interface EventBundle {
  dbId: string;
  doc: EventDoc;
  rows: SeatRow[];
  seats: Seat[];
}

const EVENT_SELECT = "*";
const SEAT_SELECT = "code, row, label, price, status, hold_expires_at";

function bundle(dbId: string, ev: EventRow, rows: SeatRow[]): EventBundle {
  return {
    dbId,
    doc: toEventDoc(ev, rows),
    rows,
    seats: rows.map(toSeat),
  };
}

/** Every event on sale, with seats, cheapest-first not required. */
export async function getEventBundles(): Promise<EventBundle[]> {
  const { data: events, error } = await db()
    .from("event")
    .select(EVENT_SELECT)
    .order("id");
  if (error || !events) return [];

  const { data: seats } = await db()
    .from("seats")
    .select(`${SEAT_SELECT}, event_id`)
    .order("code");

  return events.map((ev) =>
    bundle(
      ev.id,
      ev,
      ((seats as unknown as SeatRow[] | null) ?? []).filter(
        (s) => s.event_id === ev.id,
      ),
    ),
  );
}

/** One event by slug (used by the public event page). */
export async function getEventBundle(slug: string): Promise<EventBundle | null> {
  const { data: ev } = await db()
    .from("event")
    .select(EVENT_SELECT)
    .eq("slug", slug)
    .maybeSingle();
  if (!ev) return null;

  const { data: seats } = await db()
    .from("seats")
    .select(SEAT_SELECT)
    .eq("event_id", ev.id)
    .order("code");

  return bundle(ev.id, ev as EventRow, (seats as unknown as SeatRow[] | null) ?? []);
}

/** Free / total seat counts for the home page. */
export function freeCount(rows: SeatRow[]): number {
  return rows.filter((r) => seatState(r) === "available").length;
}
