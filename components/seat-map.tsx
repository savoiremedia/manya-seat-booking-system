"use client";

import { useState } from "react";
import { SeatGlyphPaths, SeatPrice, rupee } from "./seat-glyph";
import type { Seat, SeatState } from "@/lib/types";

/* Public booking map — the theatre-seat glyph in the admin state palette:
   free = red #E5092D, waiting = #d1d5db, booked = #374151. Selection keeps
   the blush + burnt-orange ring and scales the seat up. Price sits in the
   backrest window (transparent → the tint shows through, text stays ink). */

const FILL: Record<SeatState, string> = {
  available: "fill-[#E5092D]",
  pending: "fill-[#d1d5db]",
  booked: "fill-[#374151]",
};
const SELECTED = "fill-[#800000] ";

const STATE_LABEL: Record<SeatState, string> = {
  available: "available",
  pending: "waiting for payment",
  booked: "booked",
};

export function Legend({
  counts,
  withSelected = false,
}: {
  counts: Record<SeatState, number> & { selected?: number };
  withSelected?: boolean;
}) {
  const items: {
    state: SeatState | "selected";
    label: string;
    swatch: string;
    stroke?: number;
  }[] = [
    {
      state: "available",
      label: "Unbooked",
      swatch: "fill-[#E5092D]",
      stroke: 10,
    },
    ...(withSelected
      ? [
          {
            state: "selected" as const,
            label: "Selected",
            swatch: SELECTED,
          },
        ]
      : []),
    { state: "pending", label: "Waiting", swatch: "fill-[#d1d5db]" },
    { state: "booked", label: "Booked", swatch: "fill-[#374151]" },
  ];
  return (
    <ul className="flex flex-wrap items-center gap-2">
      {items.map((it) => (
        <li key={it.state} className="flex items-center gap-2 px-3 py-1.5">
          <svg viewBox="0 0 512 512" aria-hidden className="size-5 shrink-0">
            <SeatGlyphPaths className={it.swatch} strokeWidth={it.stroke} />
          </svg>
          <span className="text-sm text-ink2">
            {it.label} (
            {it.state === "selected"
              ? (counts.selected ?? 0)
              : counts[it.state]}
            )
          </span>
        </li>
      ))}
    </ul>
  );
}

export function SeatMap({
  rows,
  cols,
  seats,
  states,
  selectedIds,
  onSelect,
  readOnly = false,
}: {
  rows: string[];
  cols: number;
  seats: Seat[];
  states: Record<string, SeatState>;
  selectedIds?: string[];
  onSelect: (seat: Seat, state: SeatState) => void;
  readOnly?: boolean;
}) {
  const [hover, setHover] = useState<Seat | null>(null);
  const byLabel = new Map(seats.map((s) => [s.label, s]));

  return (
    <div className="w-full overflow-x-auto pb-2">
      <div className="min-w-[560px]">
        {/* stage — soft arc, the one curve on the page */}
        <div className="mb-7 flex flex-col items-center gap-1.5">
          <div className="h-7 w-full max-w-md rounded-t-full border-t-2 border-ink" />
          <span className="label-mono text-ink3">Stage</span>
        </div>

        <div className="flex flex-col items-center gap-3">
          {rows.map((row) => (
            <div key={row} className="flex items-center gap-3">
              <span className="label-mono w-4 shrink-0 text-ink3">{row}</span>
              <div className="flex items-center justify-center gap-2">
                {Array.from({ length: cols }, (_, i) => {
                  const label = `${row}${i + 1}`;
                  const seat = byLabel.get(label);
                  if (!seat)
                    return <span key={label} className="size-16 xl:size-18" />;
                  const state = states[seat.id] ?? "available";
                  const selected = (selectedIds ?? []).includes(seat.id);
                  const available = state === "available" || selected;
                  return (
                    <button
                      key={label}
                      type="button"
                      // aria-disabled, not [disabled]: a disabled button
                      // swallows mouse/focus events and kills the price readout
                      aria-disabled={readOnly || (!selected && !available)}
                      aria-pressed={selected}
                      aria-label={`Seat ${label}, ${rupee(seat.price)}, ${
                        selected ? "selected" : STATE_LABEL[state]
                      }`}
                      onClick={() => {
                        if (readOnly) return;
                        onSelect(seat, state);
                        // touch has no hover — surface the price on tap too
                        setHover(seat);
                      }}
                      onMouseEnter={() => setHover(seat)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={() => setHover(seat)}
                      onBlur={() => setHover(null)}
                      className={[
                        "flex size-16  shrink-0 outline-none transition-transform duration-fast ease-ledger xl:size-18",
                        "focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-tint",
                        // selected seats grow so the pick is obvious on the map
                        selected ? "z-10 scale-110" : "",
                        !readOnly && !selected && available
                          ? "hover:-translate-y-px"
                          : "",
                        readOnly
                          ? "cursor-default"
                          : !available
                            ? "cursor-not-allowed"
                            : "cursor-pointer",
                      ].join(" ")}
                    >
                      <svg
                        viewBox="0 0 512 512"
                        aria-hidden
                        className="h-full w-full"
                      >
                        <SeatGlyphPaths
                          className={selected ? SELECTED : FILL[state]}
                        />
                        <SeatPrice price={seat.price} />
                      </svg>
                    </button>
                  );
                })}
              </div>
              <span className="label-mono w-4 shrink-0 text-right text-ink3">
                {row}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-7 flex min-h-6 items-center justify-center">
          <p className="label-mono text-ink3">
            {hover
              ? `${hover.label} · ₹${hover.price.toLocaleString("en-IN")}`
              : "Pick up to 5 seats"}
          </p>
        </div>
      </div>
    </div>
  );
}
