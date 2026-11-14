"use client";

import type { EventRow } from "@/lib/db";

export function EventPicker({
  events,
  eventSlug,
  onPick,
}: {
  events: EventRow[];
  eventSlug: string;
  onPick: (slug: string) => void;
}) {
  return (
    <fieldset className="mt-8">
      <legend className="label-mono text-ink3">1 · Event</legend>
      <div className="mt-3 flex flex-wrap gap-3">
        {events.map((e) => {
          const active = e.slug === eventSlug;
          return (
            <button
              key={e.slug}
              type="button"
              aria-pressed={active}
              onClick={() => onPick(e.slug)}
              className={`rounded-2xl border px-4 py-3 text-left transition-all duration-fast focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper ${
                active
                  ? "border-ink bg-ink text-paper"
                  : "border-rule2 bg-surface hover:border-ink shadow-lift"
              }`}
            >
              <span className="block font-medium">{e.name}</span>
              <span
                className={`label-mono mt-1 block ${active ? "text-paper/80" : "text-ink3"}`}
              >
                {e.date} · {e.city}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
