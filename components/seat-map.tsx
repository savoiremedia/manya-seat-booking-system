"use client";

import { useState } from "react";
import type { Seat, SeatState } from "@/lib/types";

const FILL: Record<SeatState, string> = {
  available:
    "bg-surface text-ink2 border-rule2 hover:border-ink hover:text-ink hover:-translate-y-px",
  pending: "bg-wait text-paper border-wait cursor-not-allowed",
  booked: "bg-book text-paper border-book cursor-not-allowed",
};

const STATE_LABEL: Record<SeatState, string> = {
  available: "available",
  pending: "waiting for payment",
  booked: "booked",
};

export function Legend({ counts }: { counts: Record<SeatState, number> }) {
  const items: { state: SeatState; label: string; swatch: string }[] = [
    { state: "available", label: "White — unbooked", swatch: "bg-surface border-rule2" },
    { state: "pending", label: "Grey — waiting", swatch: "bg-wait border-wait" },
    { state: "booked", label: "Green — booked", swatch: "bg-book border-book" },
  ];
  return (
    <ul className="flex flex-wrap items-center gap-x-6 gap-y-3">
      {items.map((it) => (
        <li key={it.state} className="flex items-center gap-2.5">
          <span
            aria-hidden
            className={`inline-block h-3.5 w-3.5 border ${it.swatch}`}
          />
          <span className="text-sm text-ink2">{it.label}</span>
          <span className="label-mono tabular text-ink3">
            {counts[it.state]}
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
  selectedId,
  onSelect,
  readOnly = false,
}: {
  rows: string[];
  cols: number;
  seats: Seat[];
  states: Record<string, SeatState>;
  selectedId?: string | null;
  onSelect: (seat: Seat, state: SeatState) => void;
  readOnly?: boolean;
}) {
  const [hover, setHover] = useState<Seat | null>(null);
  const byLabel = new Map(seats.map((s) => [s.label, s]));

  return (
    <div className="w-full overflow-x-auto pb-2">
      <div className="min-w-[560px]">
        {/* stage */}
        <div className="mb-8 flex flex-col items-center gap-1.5">
          <div className="h-px w-full bg-ink" />
          <span className="label-mono text-ink3">Stage</span>
        </div>

        <div className="flex flex-col gap-2.5">
          {rows.map((row) => (
            <div key={row} className="flex items-center gap-2.5">
              <span className="label-mono w-4 shrink-0 text-ink3">{row}</span>
              <div className="flex flex-1 items-center gap-2">
                {Array.from({ length: cols }, (_, i) => {
                  const label = `${row}${i + 1}`;
                  const seat = byLabel.get(label);
                  if (!seat) return <span key={label} className="size-8" />;
                  const state = states[seat.id] ?? "available";
                  const selected = selectedId === seat.id;
                  return (
                    <button
                      key={label}
                      type="button"
                      // aria-disabled, not [disabled]: a disabled button
                      // swallows mouse/focus events and kills the price readout
                      aria-disabled={readOnly || state !== "available"}
                      aria-pressed={selected}
                      aria-label={`Seat ${label}, ${rupee(seat.price)}, ${STATE_LABEL[state]}`}
                      onClick={() => {
                        if (readOnly) return;
                        onSelect(seat, state);
                      }}
                      onMouseEnter={() => setHover(seat)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={() => setHover(seat)}
                      onBlur={() => setHover(null)}
                      className={[
                        "tabular flex size-8 shrink-0 items-center justify-center border text-[0.64rem] leading-none transition-all duration-fast ease-ledger outline-none",
                        "focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper",
                        selected
                          ? "ring-2 ring-stamp ring-offset-2 ring-offset-paper"
                          : "",
                        FILL[state],
                        readOnly ? "cursor-default hover:translate-y-0" : "",
                      ].join(" ")}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 flex min-h-6 items-center justify-center">
          <p className="label-mono text-ink3">
            {hover
              ? `${hover.label} · ₹${hover.price.toLocaleString("en-IN")}`
              : "Hover a seat for its price"}
          </p>
        </div>
      </div>
    </div>
  );
}

function rupee(n: number) {
  return "₹" + n.toLocaleString("en-IN");
}
