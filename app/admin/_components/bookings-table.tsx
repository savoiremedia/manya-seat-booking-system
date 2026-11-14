"use client";

import Link from "next/link";
import { rupees, shortTime } from "@/lib/format";
import { seatsOf, type BookingRow } from "@/lib/db";
import type { BookingStatus } from "@/lib/types";

const STATUS_TEXT: Record<BookingStatus, [string, string]> = {
  held: ["Held", "text-wait"],
  pending_review: ["Under review", "text-wait"],
  approved: ["Confirmed", "text-book"],
  rejected: ["Not matched", "text-alarm"],
  expired: ["Expired", "text-alarm"],
};

const STATUS_BG: Record<BookingStatus, string> = {
  held: "bg-tint",
  pending_review: "bg-tint",
  approved: "bg-booktint",
  rejected: "bg-stamptint",
  expired: "bg-stamptint",
};

export function BookingsTable({
  rows,
  total,
  filtered,
  copied,
  onCopy,
  onClear,
}: {
  rows: BookingRow[];
  total: number;
  filtered: boolean;
  copied: string | null;
  onCopy: (reference: string) => void;
  onClear: () => void;
}) {
  return (
    <>
      <p className="label-mono mt-6 text-ink3" aria-live="polite">
        {rows.length} of {total} booking{total === 1 ? "" : "s"}
      </p>

      {rows.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-dashed border-rule2 px-6 py-16 text-center text-ink2">
          {filtered ? (
            <>
              <p className="font-medium text-ink">Nothing matches.</p>
              <p className="mt-2 text-sm">
                Try a different name or number, or clear the filter.
              </p>
              <button
                type="button"
                onClick={onClear}
                className="label-mono mt-5 rounded-full border border-rule2 px-4 py-2 text-ink2 transition-colors duration-fast hover:border-ink hover:text-ink"
              >
                Clear search &amp; filter
              </button>
            </>
          ) : (
            <p>No bookings yet — the first one will show up here.</p>
          )}
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-3xl border border-rule2 bg-surface shadow-lift">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-ink">
                {["Booked", "Attendee", "Event · Seat", "Amount", "Status", "Receipt"].map(
                  (h) => (
                    <th
                      key={h}
                      scope="col"
                      className="label-mono px-4 py-3 font-normal text-ink3"
                    >
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => {
                const [statusLabel, statusClass] = STATUS_TEXT[b.status];
                return (
                  <tr
                    key={b.id}
                    className="border-b border-rule align-top transition-colors duration-fast hover:bg-tint"
                  >
                    <td className="tabular px-4 py-3 text-ink2">
                      {shortTime(Date.parse(b.created_at))}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{b.name || "—"}</p>
                      <p className="tabular mt-0.5 text-ink2">{b.phone || "—"}</p>
                      {b.email && (
                        <p className="mt-0.5 max-w-44 truncate text-ink3">
                          {b.email}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p>{b.event?.name ?? "—"}</p>
                      <p className="label-mono mt-0.5 text-ink2">
                        {seatsOf(b)
                          .map((s) => s.code)
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                    </td>
                    <td className="tabular px-4 py-3">{rupees(b.amount)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`label-mono rounded-full border border-rule2 px-2.5 py-1 ${statusClass} ${STATUS_BG[b.status]}`}
                      >
                        {statusLabel}
                      </span>
                      <p className="label-mono mt-1 text-ink3">{b.reference}</p>
                    </td>
                    <td className="px-4 py-3">
                      {b.status === "approved" ? (
                        <div className="flex flex-col items-start gap-1.5">
                          <Link
                            href={`/receipt/${b.reference}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="label-mono rounded-full border border-ink px-3 py-1.5 transition-colors duration-fast hover:bg-ink hover:text-paper focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                          >
                            Open &amp; print
                          </Link>
                          <button
                            type="button"
                            onClick={() => onCopy(b.reference)}
                            className="label-mono text-ink2 underline decoration-rule2 underline-offset-4 transition-colors duration-fast hover:text-ink"
                          >
                            {copied === b.reference ? "Copied ✓" : "Copy link"}
                          </button>
                        </div>
                      ) : (
                        <span className="text-ink3">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
