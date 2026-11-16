"use client";

import { SeatGlyphPaths, rupee, shortPrice } from "@/components/seat-glyph";
import type { Seat, SeatState } from "@/lib/types";

/* Admin-only seat chart: the shared theatre-seat glyph (red = free), price
   set on the seat cushion in white. The public SeatMap uses the same
   state palette now; only the price placement differs. */

const SEAT_FILL: Record<SeatState, string> = {
  available: "#E5092D",
  pending: "#d1d5db",
  booked: "#374151",
};

const STATE_LABEL: Record<SeatState, string> = {
  available: "available",
  pending: "waiting for payment",
  booked: "booked",
};

/** Seat glyph with the price on the cushion (white on the state fill). */
function SeatGlyph({ price, state }: { price: number; state: SeatState }) {
  const txt = shortPrice(price);
  const fit = txt.length >= 5 ? 134 : undefined;
  return (
    <svg viewBox="0 0 512 512" aria-hidden className="h-full w-full">
      <SeatGlyphPaths fill={SEAT_FILL[state]} />
      <text
        x={259}
        y={465}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={65}
        fontWeight={700}
        fill="white"
        textLength={fit}
        lengthAdjust={fit ? "spacingAndGlyphs" : undefined}
      >
        {txt}
      </text>
    </svg>
  );
}

export function SeatGrid({
  rows,
  cols,
  seats,
  states,
  onSeatClick,
}: {
  rows: string[];
  cols: number;
  seats: Seat[];
  states: Record<string, SeatState>;
  /** when set, pending/booked seats become buttons (opens booking detail
      e.g. to delete the booking) */
  onSeatClick?: (seatId: string) => void;
}) {
  const byLabel = new Map(seats.map((s) => [s.label, s]));

  return (
    <div className="w-full overflow-x-auto pb-2">
      <div className="min-w-[560px]">
        {/* stage — soft arc, the one curve on the page */}
        <div className="mb-7 flex flex-col items-center gap-1.5">
          <div className="h-7 w-full max-w-md rounded-t-full border-t-2 border-foreground" />
          <span className="label-mono text-muted-foreground">Stage</span>
        </div>

        <div className="flex flex-col items-center gap-3">
          {rows.map((row) => (
            <div key={row} className="flex items-center gap-3">
              <span className="label-mono w-4 shrink-0 text-muted-foreground">
                {row}
              </span>
              <div className="flex items-center justify-center gap-2">
                {Array.from({ length: cols }, (_, i) => {
                  const label = `${row}${i + 1}`;
                  const seat = byLabel.get(label);
                  if (!seat) return <span key={label} className="size-16" />;
                  const state = states[seat.id] ?? "available";
                  const clickable = !!onSeatClick && state !== "available";
                  const seatClass = `size-16 shrink-0 outline-none transition-transform duration-fast ease-ledger focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card xl:size-18 ${
                    state === "available" ? "hover:-translate-y-0.5" : ""
                  }`;
                  const aria = `Seat ${label}, ${rupee(seat.price)}, ${STATE_LABEL[state]}${
                    clickable ? " — press to view or delete booking" : ""
                  }`;
                  const glyph = <SeatGlyph price={seat.price} state={state} />;
                  if (clickable) {
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => onSeatClick(seat.id)}
                        aria-label={aria}
                        className={`${seatClass} cursor-pointer hover:-translate-y-0.5`}
                      >
                        {glyph}
                      </button>
                    );
                  }
                  return (
                    <div
                      key={label}
                      role="img"
                      aria-label={aria}
                      className={seatClass}
                    >
                      {glyph}
                    </div>
                  );
                })}
              </div>
              <span className="label-mono w-4 shrink-0 text-right text-muted-foreground">
                {row}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Neutral legend — mini seat glyphs in the exact state colors. */
export function SeatLegend({ counts }: { counts: Record<SeatState, number> }) {
  const items: { state: SeatState; label: string }[] = [
    { state: "available", label: "Free" },
    { state: "pending", label: "Waiting" },
    { state: "booked", label: "Booked" },
   
    
  ];
  return (
    <ul className="flex flex-wrap items-center gap-2">
      {items.map(({ state, label }) => (
        <li key={state} className="flex items-center gap-2 px-3 py-1.5">
          
          <svg
            viewBox="0 0 512 512"
            aria-hidden
            className="size-5 shrink-0"
          >
            <SeatGlyphPaths fill={SEAT_FILL[state]} />
          </svg>
          <span className="text-sm text-muted-foreground">
            {label} ({counts[state]})
          </span>
        </li>
      ))}
    </ul>
  );
}
