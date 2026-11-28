"use client";

import { StallGlyph, type StallGlyphState } from "@/components/stall-glyph";
import type { Stall, StallState } from "@/lib/types";

/* Admin stall chart — three large exhibition tables.
   Blue = available, Green = booked, White = waiting. */

const STATE_LABEL: Record<StallState, string> = {
  available: "Available",
  pending: "Waiting",
  booked: "Booked",
};

export function StallGrid(props: {
  stalls: Stall[];
  states: Record<string, StallState>;
  onStallClick?: (stallId: string) => void;
}) {
  const { stalls, states, onStallClick } = props;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6">
      {stalls.map((stall) => {
        const state = states[stall.id] ?? "available";
        const clickable = !!onStallClick && state !== "available";

        const inner = (
          <>
            <StallGlyph
              state={state as StallGlyphState}
              code={stall.id}
              label={stall.label}
              price={stall.price}
              className="w-full max-w-[15rem]"
            />
            <h3 className="mt-1 text-base font-bold text-slate-900 sm:text-lg">
              {stall.label}
            </h3>
            <p className="mt-0.5 text-[11px] font-medium text-slate-500 sm:text-xs">
              {stall.size ?? "10 ft × 10 ft"} · premium table
            </p>
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">
              {STATE_LABEL[state]}
            </p>
          </>
        );

        if (clickable) {
          return (
            <button
              key={stall.id}
              type="button"
              onClick={() => onStallClick(stall.id)}
              aria-label={`${stall.label}, ₹${stall.price.toLocaleString("en-IN")}, ${STATE_LABEL[state]} — press to view or delete booking`}
              className="flex cursor-pointer flex-col items-center rounded-2xl border-2 border-transparent bg-white p-4 transition-all hover:-translate-y-0.5 hover:shadow-md sm:p-5"
            >
              {inner}
            </button>
          );
        }
        return (
          <div
            key={stall.id}
            role="img"
            aria-label={`${stall.label}, ₹${stall.price.toLocaleString("en-IN")}, ${STATE_LABEL[state]}`}
            className="flex flex-col items-center rounded-2xl border-2 border-transparent bg-white p-4 sm:p-5"
          >
            {inner}
          </div>
        );
      })}
    </div>
  );
}

/** Neutral legend — coloured dots with the exhibition palette. */
export function StallLegend({ counts }: { counts: Record<StallState, number> }) {
  const items: { state: StallState; label: string; color: string }[] = [
    { state: "available", label: "Available", color: "bg-blue-500" },
    { state: "pending", label: "Waiting", color: "bg-white border border-slate-300" },
    { state: "booked", label: "Booked", color: "bg-green-500" },
  ];
  return (
    <ul className="flex flex-wrap items-center gap-2">
      {items.map(({ state, label, color }) => (
        <li key={state} className="flex items-center gap-2 px-3 py-1.5">
          <span className={`size-3.5 shrink-0 rounded-full ${color}`} />
          <span className="text-sm text-muted-foreground">
            {label} ({counts[state]})
          </span>
        </li>
      ))}
    </ul>
  );
}
