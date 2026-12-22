"use client";

import { useEffect, useState } from "react";
import { AdminChrome } from "@/components/admin-chrome";
import { browser } from "@/lib/supabase/client";
import type { BookingRow, EventRow, StallRow } from "@/lib/db";
import { EventStats } from "../_components/event-stats";
import { EventList } from "../_components/event-list";

export default function AdminEventsPage() {
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [seats, setSeats] = useState<StallRow[]>([]);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stop = false;
    Promise.all([
      browser().from("event").select("*").order("id"),
      browser().from("stalls").select("id, code, row, label, price, status, hold_expires_at, event_id"),
      browser().from("event2stall").select("id, code, row, label, price, status, hold_expires_at, event_id"),
      browser().from("bookings").select("status, amount, event:event_id(slug)"),
    ])
      .then(([evs, sts, e2s, bks]) => {
        if (stop) return;
        if (evs.error || sts.error || e2s.error || bks.error) {
          setFailed(true);
          return;
        }
        setEvents(evs.data as unknown as EventRow[]);
        setSeats([
          ...((sts.data as unknown as StallRow[]) ?? []),
          ...((e2s.data as unknown as StallRow[]) ?? []),
        ]);
        setBookings(bks.data as unknown as BookingRow[]);
      })
      .catch(() => {
        if (!stop) setFailed(true);
      });
    return () => {
      stop = true;
    };
  }, []);

  return (
    <AdminChrome
      title="Events"
      subtitle="Bundle prices (1 / 2 / 3 tables) live on each event — change them in event.stall_pricing."
    >
      <EventStats events={events} seats={seats} bookings={bookings} />

      {failed && (
        <div className="mt-6 rounded-3xl border border-alarm px-6 py-10 text-center">
          <p role="alert" className="text-alarm">
            Couldn't load the events — check your connection.
          </p>
        </div>
      )}

      {!failed && events === null && (
        <div className="mt-6 h-64 w-full animate-pulse rounded-3xl bg-tint" role="status">
          <span className="sr-only">Loading events…</span>
        </div>
      )}

      {events !== null && !failed && (
        <EventList events={events} seats={seats} bookings={bookings} />
      )}
    </AdminChrome>
  );
}
