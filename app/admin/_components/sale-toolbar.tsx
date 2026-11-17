"use client";

import { ChevronDown } from "lucide-react";
import { Legend } from "@/components/seat-map";
import type { EventRow } from "@/lib/db";
import type { SeatState } from "@/lib/types";

/* One-line counter-sale toolbar: live seat status on the left, the
   n/5 seats counter + event dropdown on the right. Replaces the stacked
   numbered section headers and the big event cards. */
export function SaleToolbar({
  events,
  eventSlug,
  onPick,
  counts,
  selectedCount,
}: {
  events: EventRow[];
  eventSlug: string;
  onPick: (slug: string) => void;
  counts: Record<SeatState, number>;
  selectedCount: number;
}) {
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      {/* seat status — left */}
      <Legend counts={counts} />

      {/* selected count + event dropdown — right */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="label-mono tabular text-muted-foreground" aria-live="polite">
          {selectedCount}/5 seats
        </span>
        <span className="relative inline-flex items-center">
          <select
            id="event-select"
            aria-label="Event"
            value={eventSlug}
            onChange={(e) => onPick(e.target.value)}
            className="h-10 max-w-full cursor-pointer appearance-none rounded-lg border border-border bg-card py-2 pl-3 pr-9 text-sm font-medium text-foreground transition-colors duration-fast hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
          >
            {events.map((e) => (
              <option key={e.slug} value={e.slug}>
                {e.name} · {e.date} · {e.city}
              </option>
            ))}
          </select>
          <ChevronDown
            size={16}
            aria-hidden
            className="pointer-events-none absolute right-3 text-muted-foreground"
          />
        </span>
      </div>
    </div>
  );
}
