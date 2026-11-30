"use client";

/* Outside-the-hall layout (Outside Area, food counters, kids play area,
   seats hall, stage) shown IN PLACE of the hall plan inside the map card
   when the visitor flips the header button. Light theme — matches the
   rest of the booking page. */

const FOOD = ["Food 1", "Food 2", "Food 3", "Food 4", "Food 5", "Food 6", "Food 7", "Food 8"];

const box = "flex items-center justify-center rounded-[5px] border-2 text-[11px] font-bold uppercase tracking-wider sm:text-xs";

const OUTSIDE_BAR = `${box} h-11 sm:h-12 border-amber-300 bg-amber-100 text-amber-900`;
const FOOD_BOX = `${box} h-9 sm:h-10 border-yellow-300 bg-yellow-100 text-yellow-900`;
const KIDS_BOX = `${box} h-40 w-1/4 shrink-0 sm:h-48 border-emerald-300 bg-emerald-100 text-emerald-900`;
const SEATS_BTN = `${box} h-40 flex-1 cursor-pointer transition-colors border-indigo-200 bg-indigo-50 text-indigo-700 hover:border-indigo-400 hover:text-indigo-600 sm:h-48`;
const STAGE_BOX = `${box} h-40 w-1/6 shrink-0 sm:h-48 border-slate-300 bg-slate-100 text-slate-600`;

export function OutsideMap({ onShowHall }: { onShowHall: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      {/* full-width outside area bar */}
      <div className={`${OUTSIDE_BAR}`}>Outside Area</div>

      {/* row of 8 food counters */}
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
        {FOOD.map((f) => (
          <div key={f} className={`${FOOD_BOX}`}>
            {f}
          </div>
        ))}
      </div>

      {/* kids play area | seats | stage */}
      <div className="flex gap-2 sm:gap-3">
        <div className={`${KIDS_BOX}`}>
          Kids Playarea
        </div>

        {/* the hall itself — tapping it brings the stall map back */}
        <button
          type="button"
          onClick={onShowHall}
          aria-label="Back to the stall floor plan"
          className={`${SEATS_BTN}`}
        >
          Seats
        </button>

        <div className={`${STAGE_BOX}`}>Stage</div>
      </div>
    </div>
  );
}
