"use client";

import type { Stall, StallState } from "@/lib/types";
import { STALL_STATE_LABEL } from "@/components/stall-glyph";

/* Zone layout for the first event, per the hand-drawn format:
   Outside Area bar on top → left column (Kids Area over Entry) → centre
   column (Food Stall bar with 8 free counters above the big Stall Area) →
   Screen on the right. Inside the Stall Area the table rows follow the
   floor sketch: top row (13 units, ROOM after 6), 24 singles, 14 doubles,
   open aisle, bottom row (12 units, ROOM after 6), with the 3 three-table
   units down the left edge and the 6 two-table units down the right edge.
   The whole strip scrolls horizontally. */

const UNIT_STATE: Record<StallState, string> = {
  available:
    "border-blue-300 bg-white text-slate-800 hover:border-blue-500 hover:shadow-md",
  pending: "border-slate-300 bg-slate-50 text-slate-500",
  booked: "border-green-300 bg-green-50 text-green-700",
};

const ZONE_LABEL =
  "text-xs font-bold uppercase tracking-[0.16em] text-slate-800";

/** Stall footprint in feet — Single 4×6 ft, 2 Tables 6×6 ft, 3 Tables 10×6 ft. */
export function unitSizeLabel(tables: number) {
  if (tables <= 1) return "4 ft × 6 ft";
  if (tables <= 2) return "6 ft × 6 ft";
  return "10 ft × 6 ft";
}

function numeric(a: Stall, b: Stall) {
  return (
    (Number(a.id.replace(/\D/g, "")) || 0) - (Number(b.id.replace(/\D/g, "")) || 0)
  );
}

function Unit({
  stall,
  state,
  selected,
  onSelect,
}: {
  stall: Stall;
  state: StallState;
  selected: boolean;
  onSelect: (stall: Stall, state: StallState) => void;
}) {
  const clickable = state === "available" || selected;
  const lShape = stall.tables > 1;
  return (
    <button
      type="button"
      disabled={!clickable}
      onClick={() => onSelect(stall, state)}
      aria-pressed={selected}
      aria-label={`${stall.label}, ₹${stall.price.toLocaleString("en-IN")}, ${
        stall.tables
      } table${stall.tables > 1 ? "s" : ""}, ${
        selected ? "Selected" : STALL_STATE_LABEL[state]
      }`}
      title={`${stall.label} · ${stall.tables} table${
        stall.tables > 1 ? "s" : ""
      } · ₹${stall.price.toLocaleString("en-IN")}`}
      className={[
        "flex h-[50px] w-[70px] shrink-0 flex-col items-center justify-center gap-1 transition-all outline-none",
        selected
          ? "border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500 ring-offset-1"
          : lShape
            ? "border-slate-300 bg-white"
            : UNIT_STATE[state],
        clickable ? "cursor-pointer" : "cursor-not-allowed opacity-90",
        lShape ? "border-t-2 border-l-2 rounded-none" : "border-2 rounded-md",
      ].join(" ")}
    >
      <span className="text-[13px] font-bold leading-tight">{stall.label}</span>
      <span className="text-[9px] font-semibold leading-none text-slate-500">
        ₹{stall.price.toLocaleString("en-IN")}
      </span>
    </button>
  );
}

type RowProps = {
  stalls: Stall[];
  states: Record<string, StallState>;
  selectedIds: string[];
  onSelect: (stall: Stall, state: StallState) => void;
};

function UnitRow({ stalls, states, selectedIds, onSelect }: RowProps) {
  return (
    <div className="flex justify-center gap-1.5">
      {stalls.map((s) => (
        <Unit
          key={s.id}
          stall={s}
          state={states[s.id] ?? "available"}
          selected={selectedIds.includes(s.id)}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}

/** A horizontal row with the fixed ROOM block inserted after `roomAfter` units. */
function UnitRowWithRoom({
  stalls,
  roomAfter,
  states,
  selectedIds,
  onSelect,
}: RowProps & { roomAfter: number }) {
  const chip = (s: Stall) => (
    <Unit
      key={s.id}
      stall={s}
      state={states[s.id] ?? "available"}
      selected={selectedIds.includes(s.id)}
      onSelect={onSelect}
    />
  );
  return (
    <div className="flex justify-center gap-1.5">
      {stalls.slice(0, roomAfter).map(chip)}
      <RoomBlock />
      {stalls.slice(roomAfter).map(chip)}
    </div>
  );
}

function UnitColumn({ stalls, states, selectedIds, onSelect }: RowProps) {
  return (
    <div className="flex shrink-0 flex-col justify-center gap-1.5">
      {stalls.map((s) => (
        <Unit
          key={s.id}
          stall={s}
          state={states[s.id] ?? "available"}
          selected={selectedIds.includes(s.id)}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}

function RoomBlock() {
  return (
    <div
      aria-hidden
      className="grid h-[50px] w-[70px] shrink-0 place-items-center rounded-md border border-dashed border-slate-300 bg-slate-100 text-[9px] font-semibold uppercase tracking-wide text-slate-400"
    >
      Room
    </div>
  );
}

export function HallMap({ stalls, states, selectedIds, onSelect }: RowProps) {
  const inZone = (zone: string) =>
    stalls.filter((s) => s.zone === zone).sort(numeric);
  const top = inZone("top");
  const singles = inZone("singles");
  const doubles = inZone("doubles");
  const bottom = inZone("bottom");
  const left = inZone("left");
  const right = inZone("right");
  const rowProps = { states, selectedIds, onSelect };

  return (
    <div className="overflow-x-auto overscroll-x-contain rounded-xl border border-slate-200 bg-slate-50/70 p-2 sm:p-3">
      <div className="flex min-w-max flex-col gap-2.5 p-1.5 sm:gap-3 sm:p-2">
        {/* ——— outside area: full-width bar ——— */}
        <div className="flex h-14 items-center justify-center rounded-2xl border border-dashed border-slate-400 bg-slate-50">
          <span className={ZONE_LABEL}>Outside Area</span>
        </div>

        {/* ——— main band ——— */}
        <div className="flex gap-2.5 sm:gap-3">
          {/* left column — Kids Area over Entry */}
          <div className="flex w-40 shrink-0 flex-col gap-2.5 sm:gap-3">
            <div className="flex grow items-center justify-center rounded-2xl border border-dashed border-slate-400 bg-slate-50 p-3">
              <span className={ZONE_LABEL}>Kids Area</span>
            </div>
            <div className="flex h-14 w-32 items-center justify-center rounded-2xl border border-dashed border-slate-400 bg-slate-50">
              <span className={ZONE_LABEL}>Entry</span>
            </div>
          </div>

          {/* centre — Food Stall bar over the Stall Area */}
          <div className="flex min-w-0 grow flex-col gap-2.5 sm:gap-3">
            {/* 8 free food counters */}
            <div className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-400 bg-slate-50 px-3 sm:gap-2.5">
              <span className={`${ZONE_LABEL} shrink-0`}>Food Stall</span>
              <span className="hidden text-[10px] font-medium text-slate-400 sm:inline">
                (free)
              </span>
              {Array.from({ length: 8 }, (_, i) => (
                <div
                  key={i}
                  aria-hidden
                  className="grid h-7 min-w-[48px] place-items-center rounded-md border border-amber-300 bg-amber-50 px-1.5 text-[10px] font-semibold text-amber-800"
                >
                  Food {i + 1}
                </div>
              ))}
            </div>

            {/* the stall area with every bookable table unit */}
            <div className="flex min-h-[250px] grow flex-col rounded-2xl border border-dashed border-slate-400 bg-white p-2.5 sm:p-3">
              {/* unit sizes — shown just above the stall area box */}
              <div className="mb-2 flex flex-wrap items-center justify-center gap-3">
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Single – 4 ft × 6 ft
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  2 Tables – 6 ft × 6 ft
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  3 Tables – 10 ft × 6 ft
                </span>
              </div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-700">
                Stall Area
              </p>
              <div className="flex grow gap-2.5 sm:gap-3">
                <UnitColumn {...rowProps} stalls={left} />

                <div className="flex grow flex-col gap-2.5 sm:gap-3">
                  {/* top row — 13 units, ROOM after 6 */}
                  <UnitRowWithRoom {...rowProps} stalls={top} roomAfter={6} />

                  {/* breathing space below the top row — the middle block gets its two rows properly spaced */}
                  <div className="h-2.5 sm:h-4" aria-hidden />

                  {/* middle — 24 singles above 14 doubles */}
                  <UnitRow {...rowProps} stalls={singles} />
                  <UnitRow {...rowProps} stalls={doubles} />

                  {/* open aisle before the bottom row */}
                  <div className="min-h-6 grow" aria-hidden />

                  {/* bottom row — 12 units, ROOM after 6 */}
                  <UnitRowWithRoom {...rowProps} stalls={bottom} roomAfter={6} />
                </div>

                <UnitColumn {...rowProps} stalls={right} />
              </div>
            </div>
          </div>

          {/* right — Screen */}
          <div className="flex w-24 shrink-0 items-center justify-center rounded-2xl border border-dashed border-slate-400 bg-slate-50 p-3">
            <span className={ZONE_LABEL}>Screen</span>
          </div>
        </div>
      </div>
    </div>
  );
}
