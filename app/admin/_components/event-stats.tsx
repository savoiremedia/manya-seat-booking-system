"use client";

import { CalendarDays, CheckCircle2, IndianRupee, LayoutGrid } from "lucide-react";
import { StatCard } from "@/components/admin-chrome";
import { seatState, type BookingRow, type EventRow, type SeatRow } from "@/lib/db";
import { rupees } from "@/lib/format";

export function EventStats({
  events,
  seats,
  bookings,
}: {
  events: EventRow[] | null;
  seats: SeatRow[];
  bookings: BookingRow[];
}) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard
        icon={CalendarDays}
        label="Events"
        value={events === null ? "—" : String(events.length)}
      />
      <StatCard icon={LayoutGrid} label="Seats" value={String(seats.length)} />
      <StatCard
        icon={CheckCircle2}
        label="Free seats"
        value={
          events === null
            ? "—"
            : String(
                events.reduce(
                  (sum, ev) =>
                    sum +
                    seats.filter(
                      (s) => s.event_id === ev.id && seatState(s) === "available",
                    ).length,
                  0,
                ),
              )
        }
        tone="text-book"
      />
      <StatCard
        icon={IndianRupee}
        label="Revenue"
        value={rupees(
          bookings
            .filter((b) => b.status === "approved")
            .reduce((sum, b) => sum + (b.amount ?? 0), 0),
        )}
      />
    </div>
  );
}
