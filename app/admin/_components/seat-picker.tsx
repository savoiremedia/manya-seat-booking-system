"use client";

import { SeatMap } from "@/components/seat-map";
import type { EventDoc, Seat, SeatState } from "@/lib/types";

export function SeatPicker({
  loading,
  doc,
  seats,
  states,
  selectedIds,
  onSelect,
}: {
  loading: boolean;
  doc: EventDoc | null;
  seats: Seat[];
  states: Record<string, SeatState>;
  selectedIds: string[];
  onSelect: (seat: Seat, state: SeatState) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Select seats — unbooked ones only, up to five"
      className="mt-4"
    >
      {loading && seats.length === 0 ? (
        <div
          className="h-64 w-full animate-pulse rounded-3xl bg-tint"
          role="status"
          aria-label="Loading seats"
        />
      ) : doc ? (
        <div className="rounded-3xl border border-rule2 bg-tint p-4 shadow-lift">
          <SeatMap
            rows={doc.rows}
            cols={doc.cols}
            seats={seats}
            states={states}
            selectedIds={selectedIds}
            onSelect={onSelect}
          />
        </div>
      ) : null}
    </div>
  );
}
