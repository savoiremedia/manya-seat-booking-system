"use client";

import { useEffect, useState } from "react";
import { AdminChrome } from "@/components/admin-chrome";
import { browser } from "@/lib/supabase/client";
import { seatState, type BookingRow, type EventRow, type SeatRow } from "@/lib/db";
import { rupees } from "@/lib/format";

interface EventLite extends EventRow {}

export default function AdminEventsPage() {
  const [events, setEvents] = useState<EventLite[] | null>(null);
  const [seats, setSeats] = useState<SeatRow[]>([]);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stop = false;
    Promise.all([
      browser().from("event").select("*").order("id"),
      browser().from("seats").select("id, code, row, label, price, status, hold_expires_at, event_id"),
      browser().from("bookings").select("status, amount, event:event_id(slug)"),
    ])
      .then(([evs, sts, bks]) => {
        if (stop) return;
        if (evs.error || sts.error || bks.error) {
          setFailed(true);
          return;
        }
        setEvents(evs.data as unknown as EventLite[]);
        setSeats((sts.data as unknown as SeatRow[]) ?? []);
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
    <AdminChrome>
      <div className="mt-8 border-b border-rule pb-3">
        <h1 className="text-2xl font-medium">Events</h1>
        <p className="mt-2 text-sm text-ink2">
          Prices are per seat and set at creation. Change them by editing the
          event seed in <span className="font-mono text-ink">supabase/migrations</span>.
        </p>
      </div>

      {failed && (
        <div className="mt-10 border border-alarm px-6 py-10 text-center">
          <p role="alert" className="text-alarm">
            Couldn't load the events — check your connection.
          </p>
        </div>
      )}

      {!failed && events === null && (
        <div className="mt-6 h-64 w-full animate-pulse bg-tint" role="status">
          <span className="sr-only">Loading events…</span>
        </div>
      )}

      {events !== null && !failed && (
        <ul className="mt-2">
          {events.map((ev) => {
            const evSeats = seats.filter((s) => s.event_id === ev.id);
            const prices = evSeats.map((s) => s.price);
            const confirmed = bookings.filter(
              (b) => b.event?.slug === ev.slug && b.status === "approved",
            ).length;
            const waiting = bookings.filter(
              (b) => b.event?.slug === ev.slug && b.status === "pending_review",
            ).length;
            const free = evSeats.filter(
              (s) => seatState(s) === "available",
            ).length;
            const revenue = bookings
              .filter(
                (b) => b.event?.slug === ev.slug && b.status === "approved",
              )
              .reduce((sum, b) => sum + (b.amount ?? 0), 0);

            return (
              <li key={ev.id} className="border-b border-rule py-7">
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                  <div>
                    <div className="flex flex-wrap items-baseline gap-3">
                      <h2 className="text-2xl font-medium">{ev.name}</h2>
                      <span className="label-mono text-ink3">{ev.code}</span>
                    </div>
                    <p className="label-mono mt-2 text-ink2">
                      {ev.date} · {ev.time} · {ev.venue}, {ev.city}
                    </p>
                  </div>
                  <p className="label-mono text-ink3">
                    UPI <span className="text-ink">{ev.upi}</span>
                  </p>
                </div>

                <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-5">
                  {[
                    ["Seats", String(evSeats.length)],
                    ["Free", String(free)],
                    ["Confirmed", String(confirmed)],
                    ["Waiting", String(waiting)],
                    ["Revenue", rupees(revenue)],
                  ].map(([k, v]) => (
                    <div key={k} className="border-t border-rule pt-3">
                      <dt className="label-mono text-ink3">{k}</dt>
                      <dd className="tabular mt-1 text-lg font-medium">{v}</dd>
                    </div>
                  ))}
                </dl>

                <p className="label-mono mt-5 text-ink3">
                  Price range {rupees(Math.min(...prices))} –{" "}
                  {rupees(Math.max(...prices))} · every seat priced individually
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </AdminChrome>
  );
}
