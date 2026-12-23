import { Repeat, X } from "lucide-react";
import { HallMap } from "@/components/hall-map";
import { AntiliaMap } from "@/components/antilia-map";
import { OutsideMap } from "@/components/outside-map";
import type { Stall, StallState } from "@/lib/types";

/** The floor-plan card: map (hall / Antillia / outside), notice and the
 *  mobile picked-table chip rail. */
export function MapCard({
  isHall,
  isAntilia,
  outsideOpen,
  onToggleOutside,
  stalls,
  liveStates,
  picked,
  onSelect,
  onRemove,
  onClear,
  notice,
}: {
  isHall: boolean;
  isAntilia: boolean;
  outsideOpen: boolean;
  onToggleOutside: () => void;
  stalls: Stall[];
  liveStates: Record<string, StallState>;
  picked: Stall[];
  onSelect: (stall: Stall, state: StallState) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  notice: string | null;
}) {
  return (
    <div className="min-w-0 sm:rounded-2xl sm:border sm:border-slate-200 sm:bg-white  shadow-xs sm:p-6">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 sm:pb-4">
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-900 sm:text-base">
            Exhibition Floor Plan
          </p>
        </div>
        {isHall && (
          <button
            type="button"
            onClick={onToggleOutside}
            className="shrink-0 inline-flex items-center gap-2 text-[11px] italic font-bold text-slate-600 cursor-pointer sm:text-xs"
          >
            {outsideOpen ? "See Seat Layout" : "See Outside Area"}{" "}
            <Repeat size={12} />
          </button>
        )}
      </div>

      <div className="py-4 sm:py-6">
        {outsideOpen ? (
          <OutsideMap onShowHall={onToggleOutside} />
        ) : isAntilia ? (
          <AntiliaMap
            stalls={stalls}
            states={liveStates}
            selectedIds={picked.map((s) => s.id)}
            onSelect={onSelect}
          />
        ) : (
          <HallMap
            stalls={stalls}
            states={liveStates}
            selectedIds={picked.map((s) => s.id)}
            onSelect={onSelect}
          />
        )}
      </div>

      {notice && (
        <p className="mx-4 mb-4 rounded-lg border-l-4 border-red-400 bg-red-50 px-4 py-3 text-sm text-red-700 sm:mx-6">
          {notice}
        </p>
      )}

      {/* picked-table chip rail (mobile only) */}
      {picked.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto border-t border-slate-100 px-4 py-3 sm:px-6 lg:hidden">
          {picked.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onRemove(s.id)}
              aria-label={`Remove ${s.label}`}
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:border-indigo-400"
            >
              {s.label}
              <X size={12} strokeWidth={2.5} aria-hidden />
            </button>
          ))}
          <button
            type="button"
            onClick={onClear}
            className="shrink-0 rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-500 underline underline-offset-2 transition-colors hover:text-slate-900"
          >
            Clear all
          </button>
        </div>
      )}
    </div>
  );
}
