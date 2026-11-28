"use client";

import { rupees, shortTime } from "@/lib/format";
import type { QueueRow } from "./use-queue";

export function QueueList({
  items,
  selectedId,
  onSelect,
}: {
  items: QueueRow[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <ul className="flex flex-col overflow-hidden rounded-3xl border border-rule2 bg-surface shadow-lift">
      {items.map((b) => {
        const active = selectedId === b.id;
        return (
          <li key={b.id} className="border-b border-rule last:border-b-0">
            <button
              type="button"
              onClick={() => onSelect(b.id)}
              aria-current={active}
              className={`w-full px-4 py-4 text-left transition-colors duration-fast focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-inset ${
                active ? "bg-stamptint" : "hover:bg-tint"
              }`}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{b.name}</span>
                <span className="label-mono tabular text-ink3">
                  {b.stallLabel}
                </span>
              </div>
              <p className="label-mono mt-1.5 truncate text-ink3">
                {b.email ?? b.phone}
              </p>
              <p className="label-mono tabular mt-1 text-ink2">
                {rupees(b.amount)} ·{" "}
                {shortTime(b.submittedAt ?? b.createdAt)}
              </p>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
