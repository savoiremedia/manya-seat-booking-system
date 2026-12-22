import { db } from "./supabase/server";
import {
  stallState,
  stallTableOf,
  toEventDoc,
  toStall,
  type EventRow,
  type StallRow,
} from "./db";
import type { EventDoc, Stall } from "./types";

/** One event with its stalls, ready for pages (server) or the UI (client). */
export interface EventBundle {
  dbId: string;
  doc: EventDoc;
  stallRows: StallRow[];
  stalls: Stall[];
}

const EVENT_SELECT = "*";
const STALL_SELECT =
  "code, row, label, price, size, zone, status, hold_expires_at, tables";

/** rows from both unit tables — each event only owns rows in its own one,
 *  so filtering by event_id below picks the right catalogue per event. */
async function allStallRows(): Promise<StallRow[]> {
  const [stalls, event2] = await Promise.all([
    db().from("stalls").select(`${STALL_SELECT}, event_id`).order("code"),
    db().from("event2stall").select(`${STALL_SELECT}, event_id`).order("code"),
  ]);
  return [
    ...((stalls.data as unknown as StallRow[] | null) ?? []),
    ...((event2.data as unknown as StallRow[] | null) ?? []),
  ];
}

function bundle(dbId: string, ev: EventRow, rows: StallRow[]): EventBundle {
  return {
    dbId,
    doc: toEventDoc(ev, rows),
    stallRows: rows,
    stalls: rows.map(toStall),
  };
}

/** Every event on sale, with its stalls. */
export async function getEventBundles(): Promise<EventBundle[]> {
  const { data: events, error } = await db()
    .from("event")
    .select(EVENT_SELECT)
    .order("id");
  if (error || !events) return [];

  const rows = await allStallRows();

  return events.map((ev) =>
    bundle(
      ev.id,
      ev,
      rows.filter((s) => s.event_id === ev.id),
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

  const { data: stalls } = await db()
    .from(stallTableOf(ev as EventRow))
    .select(STALL_SELECT)
    .eq("event_id", ev.id)
    .order("code");

  return bundle(ev.id, ev as EventRow, (stalls as unknown as StallRow[] | null) ?? []);
}

/** Free stall/unit count for the home page (each chip = one bookable unit). */
export function freeStallCount(rows: StallRow[]): number {
  return rows.filter((r) => stallState(r) === "available").length;
}

/** Total stall/unit count for the home page (72 for the hall plan, 3 for grid events). */
export function totalTableCount(rows: StallRow[]): number {
  return rows.length;
}

/** Fetch active events for navigation links */
export async function getNavEvents(): Promise<{ slug: string; name: string }[]> {
  try {
    const { data: events, error } = await db()
      .from("event")
      .select("slug, name")
      .order("id");
    if (error || !events) return [];
    return events.map((e) => ({
      slug: e.slug,
      name: e.name,
    }));
  } catch {
    return [];
  }
}

/** Fetch upcoming events for hero highlights */
export async function getHeroEvents(): Promise<{ id: string; name: string; date: string; time: string; venue: string; city: string }[]> {
  try {
    const { data: events, error } = await db()
      .from("event")
      .select("slug, name, date, time, venue, city")
      .order("id");
    if (error || !events) return [];
    return events.map((e) => ({
      id: e.slug,
      name: e.name,
      date: e.date,
      time: e.time,
      venue: e.venue,
      city: e.city,
    }));
  } catch {
    return [];
  }
}
