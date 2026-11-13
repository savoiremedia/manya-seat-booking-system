"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AdminChrome } from "@/components/admin-chrome";
import { browser } from "@/lib/supabase/client";
import { rupees, shortTime } from "@/lib/format";
import { seatsOf, type BookingRow } from "@/lib/db";
import type { BookingStatus } from "@/lib/types";

const SELECT =
  "*, event:event_id(slug, name, date), booking_seats(seat:seat_id(code, label, row))";

const STATUS_TEXT: Record<BookingStatus, [string, string]> = {
  held: ["Held", "text-wait"],
  pending_review: ["Under review", "text-wait"],
  approved: ["Confirmed", "text-book"],
  rejected: ["Not matched", "text-alarm"],
  expired: ["Expired", "text-alarm"],
};

const FILTERS: { key: "all" | BookingStatus; label: string }[] = [
  { key: "all", label: "All" },
  { key: "approved", label: "Confirmed" },
  { key: "pending_review", label: "Under review" },
  { key: "held", label: "Held" },
  { key: "rejected", label: "Not matched" },
  { key: "expired", label: "Expired" },
];

export default function AdminUsersPage() {
  const [rows, setRows] = useState<BookingRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | BookingStatus>("all");
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    let stop = false;
    browser()
      .from("bookings")
      .select(SELECT)
      .order("created_at", { ascending: false })
      .then(({ data, error }: { data: unknown; error: { message: string } | null }) => {
        if (stop) return;
        if (error) {
          setFailed(true);
          return;
        }
        setRows((data as unknown as BookingRow[]) ?? []);
      })
      .catch(() => {
        if (!stop) setFailed(true);
      });
    return () => {
      stop = true;
    };
  }, []);

  // clear the "copied" tick after a moment
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 1800);
    return () => clearTimeout(t);
  }, [copied]);

  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      (rows ?? []).filter((b) => {
        if (filter !== "all" && b.status !== filter) return false;
        if (!q) return true;
        const hay = [
          b.name,
          b.phone,
          b.email ?? "",
          b.reference,
          b.event?.name ?? "",
          ...seatsOf(b).map((s) => s.label ?? ""),
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      }),
    [rows, filter, q],
  );

  async function copyLink(reference: string) {
    const url = `${window.location.origin}/receipt/${reference}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(reference);
    } catch {
      // clipboard blocked — fall back to a prompt-less noop; the link is visible
      window.prompt("Copy the receipt link:", url);
    }
  }

  return (
    <AdminChrome>
      <div className="mt-8 border-b border-rule pb-4">
        <h1 className="text-2xl font-medium">All bookings</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink2">
          Every booking across both events. Open a confirmed receipt to print
          or save it as a PDF, or copy its link to share over WhatsApp or SMS.
        </p>
      </div>

      {/* Search + status filter */}
      <div className="mt-6 flex flex-col gap-4">
        <div>
          <label htmlFor="bq" className="label-mono block text-ink2">
            Search by name, phone, email, reference, event or seat
          </label>
          <input
            id="bq"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. Aarav, 9812345678 or BK-…"
            className="mt-1.5 w-full border border-rule2 bg-paper px-3 py-2.5 text-base outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp"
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
                onClick={() => setFilter(key)}
                className={`label-mono border px-3 py-1.5 transition-colors duration-fast focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper ${
                  active
                    ? "border-ink bg-ink text-paper"
                    : "border-rule2 text-ink2 hover:border-ink hover:text-ink"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {failed && (
        <div className="mt-10 border border-alarm px-6 py-10 text-center">
          <p role="alert" className="text-alarm">
            Couldn&apos;t load the bookings — check your connection.
          </p>
        </div>
      )}

      {!failed && rows === null && (
        <div
          className="mt-6 h-64 w-full animate-pulse bg-tint"
          role="status"
          aria-label="Loading bookings"
        />
      )}

      {!failed && rows !== null && (
        <>
          <p className="label-mono mt-6 text-ink3" aria-live="polite">
            {visible.length} of {rows.length} booking{rows.length === 1 ? "" : "s"}
          </p>

          {visible.length === 0 ? (
            <div className="mt-6 border border-dashed border-rule2 px-6 py-16 text-center text-ink2">
              {q || filter !== "all" ? (
                <>
                  <p className="font-medium text-ink">Nothing matches.</p>
                  <p className="mt-2 text-sm">
                    Try a different name or number, or clear the filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setFilter("all");
                    }}
                    className="label-mono mt-5 border border-rule2 px-4 py-2 transition-colors duration-fast hover:border-ink hover:text-ink"
                  >
                    Clear search &amp; filter
                  </button>
                </>
              ) : (
                <p>No bookings yet — the first one will show up here.</p>
              )}
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto border border-rule2">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-ink">
                    {["Booked", "Attendee", "Event · Seat", "Amount", "Status", "Receipt"].map(
                      (h) => (
                        <th
                          key={h}
                          scope="col"
                          className="label-mono px-3 py-2.5 font-normal text-ink3"
                        >
                          {h}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((b) => {
                    const [statusLabel, statusClass] = STATUS_TEXT[b.status];
                    return (
                      <tr
                        key={b.id}
                        className="border-b border-rule align-top transition-colors duration-fast hover:bg-tint"
                      >
                        <td className="tabular px-3 py-3 text-ink2">
                          {shortTime(Date.parse(b.created_at))}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-medium">{b.name || "—"}</p>
                          <p className="tabular mt-0.5 text-ink2">{b.phone || "—"}</p>
                          {b.email && (
                            <p className="mt-0.5 max-w-44 truncate text-ink3">
                              {b.email}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <p>{b.event?.name ?? "—"}</p>
                          <p className="label-mono mt-0.5 text-ink2">
                            {seatsOf(b)
                              .map((s) => s.code)
                              .filter(Boolean)
                              .join(", ")}
                          </p>
                        </td>
                        <td className="tabular px-3 py-3">{rupees(b.amount)}</td>
                        <td className="px-3 py-3">
                          <span className={`label-mono ${statusClass}`}>
                            {statusLabel}
                          </span>
                          <p className="label-mono mt-1 text-ink3">{b.reference}</p>
                        </td>
                        <td className="px-3 py-3">
                          {b.status === "approved" ? (
                            <div className="flex flex-col items-start gap-1.5">
                              <Link
                                href={`/receipt/${b.reference}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="label-mono border border-ink px-3 py-1.5 transition-colors duration-fast hover:bg-ink hover:text-paper focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
                              >
                                Open &amp; print
                              </Link>
                              <button
                                type="button"
                                onClick={() => void copyLink(b.reference)}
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
      )}
    </AdminChrome>
  );
}
