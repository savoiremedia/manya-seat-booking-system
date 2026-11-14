"use client";

import { seatState, type BookingRow, type EventRow, type SeatRow } from "@/lib/db";
import { rupees } from "@/lib/format";

export function EventList({
  events,
  seats,
  bookings,
}: {
  events: EventRow[];
  seats: SeatRow[];
  bookings: BookingRow[];
}) {
  return (
    <ul className="mt-6 overflow-hidden rounded-3xl border border-rule2 bg-surface shadow-lift">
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
          <li key={ev.id} className="border-b border-rule px-5 py-6 last:border-b-0 sm:px-6">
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
  );
}
