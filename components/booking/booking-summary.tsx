import { X } from "lucide-react";
import { rupees } from "@/lib/format";
import type { EventDoc, Stall } from "@/lib/types";

/** Desktop booking-summary aside — event details, price list, picks, total. */
export function BookingSummary({
  ev,
  picked,
  pickedTables,
  holdAmount,
  unitPrices,
  onClear,
  onRemove,
}: {
  ev: EventDoc;
  picked: Stall[];
  pickedTables: number;
  holdAmount: number;
  unitPrices: { n: number; price: number }[];
  onClear: () => void;
  onRemove: (id: string) => void;
}) {
  return (
    <aside className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between gap-3 bg-slate-900 px-5 py-3.5 text-white">
          <span className="text-sm font-semibold">Booking Summary</span>
          <span className="text-xs text-slate-300">
            {pickedTables} table{pickedTables === 1 ? "" : "s"} selected
          </span>
        </div>

        <div className="border-b border-slate-100 px-5 py-4">
          <p className="text-base font-bold text-slate-900">{ev.name}</p>
          <p className="mt-1 text-xs text-slate-500">
            {ev.date} · {ev.time}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {ev.venue}, {ev.city}
          </p>
        </div>

        {/* per-unit price list */}
        <div className="border-b border-slate-100 px-5 py-4">
          <p className="mb-2 text-xs font-semibold text-slate-700">
            Table Pricing
          </p>
          {unitPrices.map((u) => (
            <div
              key={u.n}
              className="flex items-center justify-between rounded-md px-2 py-1.5 text-xs text-slate-600"
            >
              <span>
                {u.n} table{u.n > 1 ? "s" : ""}
              </span>
              <span>₹{u.price.toLocaleString("en-IN")}</span>
            </div>
          ))}
          <p className="mt-2 text-[11px] leading-snug text-slate-500">
            Price per stall — select as many tables as you need.
          </p>
        </div>

        <div className="border-b border-slate-100 px-5 py-4">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-xs font-semibold text-slate-700">
              Selected Tables
            </p>
            {picked.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                className="text-xs text-indigo-600 transition-colors hover:text-indigo-800"
              >
                Clear all
              </button>
            )}
          </div>
          {picked.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">
              No tables selected — tap an available (blue) table above.
            </p>
          ) : (
            <ul className="mt-2.5 divide-y divide-slate-100">
              {picked.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => onRemove(s.id)}
                    aria-label={`Remove ${s.label}`}
                    className="flex w-full items-center justify-between py-2 text-xs font-medium text-slate-800 transition-colors hover:text-red-600"
                  >
                    <span className="font-semibold">{s.label}</span>
                    <X
                      size={14}
                      className="text-slate-400 hover:text-red-600"
                      aria-hidden
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-slate-50/50 px-5 py-4">
          <div className="flex items-baseline justify-between border-b border-slate-200 pb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Amount Payable
            </span>
            <span className="text-2xl font-bold text-slate-900">
              {rupees(holdAmount)}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
