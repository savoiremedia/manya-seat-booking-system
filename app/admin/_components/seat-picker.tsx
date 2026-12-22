"use client";

import { StallMap } from "@/components/stall-map";
import { HallMap } from "@/components/hall-map";
import { AntiliaMap } from "@/components/antilia-map";
import type { EventDoc, Stall, StallState } from "@/lib/types";

export function StallPicker({
  loading,
  doc,
  stalls,
  states,
  selectedIds,
  onSelect,
}: {
  loading: boolean;
  doc?: EventDoc | null;
  stalls: Stall[];
  states: Record<string, StallState>;
  selectedIds: string[];
  onSelect: (stall: Stall, state: StallState) => void;
}) {
  const hall = doc?.floorPlan === "hall";
  const antilia = doc?.floorPlan === "antilia";
  return (
    <div
      role="group"
      aria-label="Select tables — available ones only"
      className="mt-4"
    >
      {loading && stalls.length === 0 ? (
        <div
          className="h-64 w-full animate-pulse rounded-2xl bg-slate-100"
          role="status"
          aria-label="Loading stalls"
        />
      ) : stalls.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          {hall ? (
            <HallMap
              stalls={stalls}
              states={states}
              selectedIds={selectedIds}
              onSelect={onSelect}
            />
          ) : antilia ? (
            <AntiliaMap
              stalls={stalls}
              states={states}
              selectedIds={selectedIds}
              onSelect={onSelect}
            />
          ) : (
            <StallMap
              stalls={stalls}
              states={states}
              selectedIds={selectedIds}
              onSelect={onSelect}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}
