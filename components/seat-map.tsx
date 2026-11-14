"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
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
  }[] = [
    {
      state: "available",
      label: "Unbooked",
      swatch: "bg-surface border-rule2",
    },
    ...(withSelected
      ? [
          {
            state: "selected" as const,
            label: "Selected",
            swatch: "bg-rise border-rise",
          },
        ]
      : []),
    { state: "pending", label: "Waiting", swatch: "bg-wait border-wait" },
    { state: "booked", label: "Booked", swatch: "bg-book border-book" },
  ];
  return (
    <ul className="flex flex-wrap items-center gap-2">
      {items.map((it) => (
        <li
          key={it.state}
          className="flex items-center gap-2 px-3 py-1.5"
        >
          <span
            aria-hidden
            className={`inline-block size-4 rounded-xl  ${it.swatch}`}
          />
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
      <div className="min-w-[500px]">
        {/* stage — soft arc, the one curve on the page */}
        <div className="mb-7 flex flex-col items-center gap-1.5">
          <div className="h-7 w-full max-w-md rounded-t-full border-t-2 border-ink" />
          <span className="label-mono text-ink3">Stage</span>
        </div>

        <div className="flex flex-col items-center gap-2.5">
          {rows.map((row) => (
            <div key={row} className="flex items-center gap-3">
              <span className="label-mono w-4 shrink-0 text-ink3">{row}</span>
              <div className="flex items-center justify-center gap-2">
                {Array.from({ length: cols }, (_, i) => {
                  const label = `${row}${i + 1}`;
                  const seat = byLabel.get(label);
                  if (!seat) return <span key={label} className="size-10" />;
                  const state = states[seat.id] ?? "available";
                  const selected = (selectedIds ?? []).includes(seat.id);
                  return (
                    <button
                      key={label}
                      type="button"
                      // aria-disabled, not [disabled]: a disabled button
                      // swallows mouse/focus events and kills the price readout
                      aria-disabled={
                        readOnly || (!selected && state !== "available")
                      }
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
                        "tabular flex size-12 md:size-13 xl:size-14 2xl:size-15 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl border leading-none transition-all duration-fast ease-ledger outline-none",
                        "focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-tint",
                        selected
                          ? "bg-rise text-ink border-stamp"
                          : FILL[state],
                        readOnly ? "cursor-default hover:translate-y-0" : "",
                      ].join(" ")}
                    >
                      {state === "available" && !selected && (
                        <span className="text-[0.8rem] font-medium">
                          {seat.col}
                        </span>
                      )}
                      {state === "booked" && !selected ? (
                        /* booked — a lock says "taken" faster than a price */
                        <Lock
                          size={20}
                          strokeWidth={2}
                          aria-hidden
                          className="text-paper"
                        />
                      ) : (
                        <span className="text-[0.58rem] md:text-[0.75rem]">
                          {shortPrice(seat.price)}
                        </span>
                      )}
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

function rupee(n: number) {
  return "₹" + n.toLocaleString("en-IN");
}

/** Compact seat price: ₹870 · ₹1k · ₹1.4k */
function shortPrice(n: number) {
  if (n < 1000) return `₹${n}`;
  const k = n / 1000;
  return `₹${k % 1 === 0 ? k : k.toFixed(1)}k`;
}
