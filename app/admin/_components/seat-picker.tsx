"use client";

import { Legend, SeatMap } from "@/components/seat-map";
import type { EventDoc, Seat, SeatState } from "@/lib/types";

export function SeatPicker({
  counts,
  loading,
  doc,
  seats,
  states,
  selectedIds,
  onSelect,
}: {
  counts: Record<SeatState, number>;
  loading: boolean;
  doc: EventDoc | null;
  seats: Seat[];
  states: Record<string, SeatState>;
  selectedIds: string[];
  onSelect: (seat: Seat, state: SeatState) => void;
}) {
  return (
    <fieldset className="mt-10">
      <legend className="label-mono text-ink3">
        2 · Seats — white ones only, up to five
      </legend>
      <div className="mt-3">
        <Legend counts={counts} />
      </div>
      {loading && seats.length === 0 ? (
        <div
          className="mt-4 h-64 w-full animate-pulse rounded-3xl bg-tint"
          role="status"
          aria-label="Loading seats"
        />
      ) : doc ? (
        <div className="mt-5 rounded-3xl border border-rule2 bg-tint p-4 shadow-lift">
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
    </fieldset>
  );
}
