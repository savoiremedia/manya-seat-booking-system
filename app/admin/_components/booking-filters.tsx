"use client";

import type { BookingStatus } from "@/lib/types";

const FILTERS: { key: "all" | BookingStatus; label: string }[] = [
  { key: "all", label: "All" },
  { key: "approved", label: "Confirmed" },
  { key: "pending_review", label: "Under review" },
  { key: "held", label: "Held" },
  { key: "rejected", label: "Not matched" },
  { key: "expired", label: "Expired" },
];

export function BookingFilters({
  query,
  filter,
  onQuery,
  onFilter,
}: {
  query: string;
  filter: "all" | BookingStatus;
  onQuery: (value: string) => void;
  onFilter: (value: "all" | BookingStatus) => void;
}) {
  return (
    <div className="mt-6 flex flex-col gap-4">
      <div>
        <label htmlFor="bq" className="label-mono block text-ink2">
          Search by name, phone, email, reference, event or seat
        </label>
        <input
          id="bq"
          type="text"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="e.g. Aarav, 9812345678 or BK-…"
          className="mt-1.5 w-full rounded-lg border border-rule2 bg-paper px-3.5 py-2.5 text-base outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp"
        />
      </div>
      <div
        role="group"
        aria-label="Filter by status"
        className="flex flex-wrap gap-2"
      >
        {FILTERS.map(({ key, label }) => {
          const active = filter === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => onFilter(key)}
              className={`label-mono rounded-full border px-3.5 py-1.5 transition-colors duration-fast focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper ${
                active
                  ? "border-ink bg-ink text-paper"
                  : "border-rule2 bg-surface text-ink2 hover:border-ink hover:text-ink"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
