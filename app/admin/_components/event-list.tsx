"use client";

import { ArrowRight } from "lucide-react";
import { stallState, type BookingRow, type EventRow, type StallRow } from "@/lib/db";
import { rupees } from "@/lib/format";
import Link from "next/link";

/* Card images live in public/events/ — keyed by event slug. Unknown slugs
   get a neutral placeholder so future events never show a broken image. */
const EVENT_IMAGES: Record<string, string> = {
  "jazz-night": "/events/jazz-under-the-dome.jpg",
  "founders-summit": "/events/founders-summit.jpg",
};

export function EventList({
  events,
  seats,
  bookings,
}: {
  events: EventRow[];
  seats: StallRow[];
  bookings: BookingRow[];
}) {
  return (
    <ul className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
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
          (s) => stallState(s) === "available",
        ).length;
        const revenue = bookings
          .filter(
            (b) => b.event?.slug === ev.slug && b.status === "approved",
          )
          .reduce((sum, b) => sum + (b.amount ?? 0), 0);
        const img = EVENT_IMAGES[ev.slug];

        return (
          <li
            key={ev.id}
            className="flex flex-col overflow-hidden rounded-lg border border-border bg-card"
          >
            {img ? (
              <img
                src={img}
                alt={ev.name}
                loading="lazy"
                className="h-64 w-full object-cover"
              />
            ) : (
              <div
                aria-hidden
                className="flex h-64 w-full items-center justify-center bg-muted"
              >
                <span className="label-mono text-2xl text-muted-foreground">
                  {ev.code}
                </span>
              </div>
            )}

            <div className="flex flex-1 flex-col p-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg leading-snug font-medium">{ev.name}</h2>
              
              </div>
              <p className="label-mono mt-1.5 text-muted-foreground">
                {ev.date} · {ev.time}
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {ev.venue}, {ev.city}
              </p>

              <dl className="mb-4 mt-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-3 border-t border-border pt-3">
                {[
                  ["Tables", String(evSeats.length)],
                  ["Free", String(free)],
                  ["Confirmed", String(confirmed)],
                  ["Waiting", String(waiting)],
                  ["Revenue", rupees(revenue)],
                  [
                    "Price range",
                    prices.length > 0
                      ? `${rupees(Math.min(...prices))}–${rupees(Math.max(...prices))}`
                      : "—",
                  ],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="label-mono text-muted-foreground">{k}</dt>
                    <dd className="tabular mt-1 text-base font-medium">
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>

              <Link
                href={`/admin/seats?event=${ev.slug}`}
                className="label-mono justify-between bg-accent w-full mt-auto inline-flex items-center gap-1.5 self-start rounded-full   px-4 py-2 text-[#374151] transition-colors duration-fast hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                Open stall chart
                <ArrowRight size={14} strokeWidth={2} aria-hidden />
              </Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
