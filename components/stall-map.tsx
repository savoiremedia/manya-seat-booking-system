"use client";

import { StallGlyph, STALL_STATE_LABEL, type StallGlyphState } from "@/components/stall-glyph";
import type { Stall, StallState } from "@/lib/types";

/* Exhibition floor: 3 large tables per event.
   Blue = available, Green = booked, White = waiting. */

const CARD_STYLES: Record<
  StallState,
  { card: string; label: string; dot: string }
> = {
  available: {
    card: "border-blue-300 bg-white hover:border-blue-500 hover:shadow-xl hover:-translate-y-0.5",
    label: "text-blue-700",
    dot: "bg-blue-500",
  },
  booked: {
    card: "border-green-300 bg-green-50/60",
    label: "text-green-700",
    dot: "bg-green-500",
  },
  pending: {
    card: "border-slate-300 bg-white",
    label: "text-slate-500",
    dot: "bg-white border border-slate-300",
  },
};

export function StallLegend({
  counts,
}: {
  counts: Record<StallState, number> & { selected?: number };
}) {
  const items: { color: string; label: string; count: number }[] = [
    { color: "bg-blue-500", label: "Available", count: counts.available },
  ];
  if ((counts.selected ?? 0) > 0) {
    items.push({
      color: "bg-indigo-600",
      label: "Selected",
      count: counts.selected!,
    });
  }
  items.push(
    { color: "bg-green-500", label: "Booked", count: counts.booked },
    { color: "bg-white border border-slate-300", label: "Waiting", count: counts.pending },
  );
  return (
    <div className="flex flex-wrap items-center justify-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-3 shadow-xs">
      {items.map((it) => (
        <div key={it.label} className="flex items-center gap-2">
          <span className={`size-3.5 rounded-full ${it.color} shrink-0`} />
          <span className="text-xs font-medium text-slate-700">
            {it.label} ({it.count})
          </span>
        </div>
      ))}
    </div>
  );
}

export function StallMap({
  stalls,
  states,
  selectedIds,
  onSelect,
}: {
  stalls: Stall[];
  states: Record<string, StallState>;
  selectedIds: string[];
  onSelect: (stall: Stall, state: StallState) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 p-2 sm:grid-cols-3 sm:gap-6 sm:p-4">
      {stalls.map((stall) => {
        const state = states[stall.id] ?? "available";
        const selected = selectedIds.includes(stall.id);
        const style = CARD_STYLES[state];
        const clickable = state === "available" || selected;

        return (
          <button
            key={stall.id}
            type="button"
            disabled={!clickable}
            onClick={() => onSelect(stall, state)}
            aria-pressed={selected}
            aria-label={`${stall.label}, ₹${stall.price.toLocaleString("en-IN")}, ${
              selected ? "Selected" : STALL_STATE_LABEL[state]
            }`}
            className={[
              "group relative flex flex-col items-center rounded-2xl border-2 p-4 text-center transition-all outline-none sm:p-5",
              selected
                ? "border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500 ring-offset-2 shadow-lg"
                : style.card,
              clickable ? "cursor-pointer" : "cursor-not-allowed opacity-90",
            ].join(" ")}
          >
            <StallGlyph
              state={state as StallGlyphState}
              code={stall.id}
              label={stall.label}
              price={stall.price}
              selected={selected}
              className="w-full max-w-[16rem]"
            />

            <div className="mt-1 w-full">
              <h3 className="text-base font-bold text-slate-900 sm:text-lg">
                {stall.label}
              </h3>
              <p className="mt-0.5 text-[11px] font-medium text-slate-500 sm:text-xs">
                {stall.size ?? "10 ft × 10 ft"} · premium table
              </p>
              <p
                className={`mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                  selected
                    ? "border-indigo-200 bg-indigo-100 text-indigo-700"
                    : state === "booked"
                      ? "border-green-200 bg-green-100 text-green-700"
                      : state === "pending"
                        ? "border-slate-200 bg-slate-100 text-slate-600"
                        : "border-blue-200 bg-blue-100 text-blue-700"
                }`}
              >
                <span className={`size-2 rounded-full ${style.dot}`} />
                {selected ? "Selected" : STALL_STATE_LABEL[state]}
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
