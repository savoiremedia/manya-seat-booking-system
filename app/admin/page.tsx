"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AdminChrome } from "@/components/admin-chrome";
import { browser } from "@/lib/supabase/client";
import { toBooking, seatsOf, type BookingRow } from "@/lib/db";
import { rupees, shortTime } from "@/lib/format";
import type { Booking } from "@/lib/types";

const QUEUE_SELECT =
  "*, event:event_id(name), booking_seats(seat:seat_id(label))";

interface QueueRow extends Booking {
  seatLabel: string;
  eventName: string;
}

/** Admin session (RLS: authenticated reads bookings) + live queue. */
function useQueue() {
  const [rows, setRows] = useState<QueueRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await browser()
      .from("bookings")
      .select(QUEUE_SELECT)
      .order("created_at", { ascending: false });
    if (error || !data) {
      setFailed(true);
      return;
    }
    setFailed(false);
    setRows(
      (data as unknown as BookingRow[]).map((r) => ({
        ...toBooking(r),
        seatLabel:
          seatsOf(r)
            .map((s) => s.label)
            .filter(Boolean)
            .join(", ") || "—",
        eventName: r.event?.name ?? "—",
      })),
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const channel = browser()
      .channel("admin:bookings")
      .on("broadcast", { event: "changed" }, () => {
        void load();
      })
      .subscribe();
    return () => {
      void browser().removeChannel(channel);
    };
  }, [load]);

  return { rows, failed, reload: load };
}

/** Seeded rows have no real file — show a stand-in so the flow is reviewable. */
function Proof({
  reference,
  path,
  alt,
}: {
  reference: string;
  path?: string;
  alt: string;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(
    !!path && !path.startsWith("demo://"),
  );

  useEffect(() => {
    if (!path || path.startsWith("demo://")) return;
    let stop = false;
    fetch(`/api/admin/bookings/${reference}/proof`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data: { url: string }) => {
        if (!stop) setUrl(data.url);
      })
      .catch(() => {
        if (!stop) setFailed(true);
      })
      .finally(() => {
        if (!stop) setLoading(false);
      });
    return () => {
      stop = true;
    };
  }, [reference, path]);

  if (loading) {
    return (
      <div
        className="aspect-[3/4] w-full animate-pulse bg-tint"
        role="status"
        aria-label="Loading payment screenshot"
      />
    );
  }

  if (!url || failed) {
    return (
      <div className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 border border-rule2 bg-tint text-center">
        <span className="label-mono text-ink3">UPI success screen</span>
        <span className="label-mono text-ink3">no image on this demo row</span>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      onError={() => setFailed(true)}
      className="max-h-[28rem] w-full border border-rule bg-paper object-contain"
    />
  );
}

function Detail({
  booking,
  onDecided,
}: {
  booking: QueueRow;
  onDecided: () => void;
}) {
  const [note, setNote] = useState("");
  const [confirmReject, setConfirmReject] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(action: "approve" | "reject") {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/bookings/${booking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note: note || undefined }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(
          (data.error ?? "").includes("booking_not_pending")
            ? "This booking was already decided — the queue will refresh."
            : "Couldn't save that decision — try again.",
        );
        return;
      }
      setConfirmReject(false);
      onDecided();
    } catch {
      setError("Network error — the decision wasn't saved. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border border-ink bg-surface">
      <div className="flex items-baseline justify-between border-b border-rule px-5 py-3">
        <span className="label-mono text-ink3">Review</span>
        <span className="label-mono tabular text-stamp">
          {booking.id.toUpperCase()}
        </span>
      </div>

      <div className="grid gap-6 p-5 md:grid-cols-2">
        <div>
          <Proof
            reference={booking.id}
            path={booking.screenshot}
            alt={`Payment screenshot from ${booking.name}`}
          />
          <p className="label-mono mt-2 text-ink3">
            Uploaded {booking.submittedAt ? shortTime(booking.submittedAt) : "—"}
          </p>
        </div>

        <dl className="flex flex-col gap-2.5 text-sm">
          {[
            ["Name", booking.name],
            ["Email", booking.email ?? "—"],
            ["Phone", booking.phone],
            ["Event", booking.eventName],
            ["Seat", booking.seatLabel],
            ["Expected", rupees(booking.amount)],
            ["Held", shortTime(booking.createdAt)],
          ].map(([k, v]) => (
            <div
              key={k}
              className="flex items-baseline justify-between gap-4 border-b border-rule pb-2"
            >
              <dt className="label-mono shrink-0 text-ink3">{k}</dt>
              <dd className="truncate text-right">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="border-t border-rule px-5 py-4">
        <label htmlFor="note" className="label-mono block text-ink2">
          Note (optional)
        </label>
        <input
          id="note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Amount matched, ref verified…"
          className="mt-1.5 w-full border border-rule2 bg-paper px-3 py-2.5 outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp"
        />

        {/* reserved so an error can't shift the buttons */}
        <div className="mt-3 min-h-4">
          {error && (
            <p role="alert" className="text-xs text-alarm">
              {error}
            </p>
          )}
        </div>

        <div className="mt-2 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void decide("approve")}
            disabled={busy}
            aria-busy={busy}
            className="label-mono bg-book px-5 py-3 text-paper transition-all duration-fast hover:bg-ink focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-px disabled:opacity-60"
          >
            {busy ? "Saving…" : "✓ Confirm & send receipt"}
          </button>

          {confirmReject ? (
            <div className="flex flex-wrap items-center gap-3 border border-alarm px-4 py-2">
              <span className="text-sm text-alarm">
                Reject and free seat {booking.seatLabel}?
              </span>
              <button
                type="button"
                onClick={() => void decide("reject")}
                disabled={busy}
                className="label-mono bg-alarm px-4 py-2 text-paper transition-all duration-fast hover:bg-ink disabled:opacity-60"
              >
                Yes, reject
              </button>
              <button
                type="button"
                onClick={() => setConfirmReject(false)}
                className="label-mono text-ink3 underline underline-offset-4 hover:text-ink"
              >
                Keep reviewing
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReject(true)}
              className="label-mono border border-alarm px-5 py-3 text-alarm transition-colors duration-fast hover:bg-alarm hover:text-paper focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
            >
              ✕ Reject
            </button>
          )}
        </div>
        <p className="mt-3 text-xs text-ink3">
          Confirming marks the seat green and emails the receipt. Rejecting
          returns the seat to white and tells the customer why.
        </p>
      </div>
    </div>
  );
}

export default function AdminPage() {
  const { rows, failed, reload } = useQueue();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const queue = (rows ?? []).filter((b) => b.status === "pending_review");
  const confirmed = (rows ?? []).filter((b) => b.status === "approved").length;
  const selected = queue.find((b) => b.id === selectedId) ?? queue[0] ?? null;

  return (
    <AdminChrome>
      <div className="mt-8 flex flex-wrap items-baseline justify-between gap-4 border-b border-rule pb-3">
        <h1 className="text-2xl font-medium">Verification queue</h1>
        <p className="label-mono tabular text-ink3">
          {rows === null
            ? "Loading…"
            : `${queue.length} waiting · ${confirmed} confirmed`}
        </p>
      </div>

      {failed && rows === null && (
        <div className="mt-10 border border-alarm px-6 py-10 text-center">
          <p role="alert" className="text-alarm">
            Couldn't load the queue — check your connection.
          </p>
          <button
            type="button"
            onClick={() => void reload()}
            className="label-mono mt-4 border border-rule2 px-4 py-2.5 transition-colors duration-fast hover:border-ink"
          >
            Try again
          </button>
        </div>
      )}

      {rows === null && !failed && (
        <div className="mt-8 grid gap-8 lg:grid-cols-[18rem_1fr] lg:gap-10">
          <div className="h-40 w-full animate-pulse bg-tint" role="status" />
          <div className="h-80 w-full animate-pulse bg-tint" />
          <span className="sr-only">Loading the verification queue…</span>
        </div>
      )}

      {rows !== null && queue.length === 0 && !failed && (
        <div className="mt-10 border border-dashed border-rule2 px-6 py-16 text-center">
          <p className="font-heading text-2xl">All caught up.</p>
          <p className="mt-2 text-ink2">
            No screenshots waiting. New submissions appear here instantly.
          </p>
          <Link
            href="/admin/seats"
            className="label-mono mt-6 inline-block border border-rule2 px-4 py-2.5 transition-colors duration-fast hover:border-ink"
          >
            View the seat chart
          </Link>
        </div>
      )}

      {rows !== null && queue.length > 0 && (
        <div className="mt-8 grid gap-8 lg:grid-cols-[18rem_1fr] lg:gap-10">
          <ul className="flex flex-col">
            {queue.map((b) => {
              const active = selected?.id === b.id;
              return (
                <li key={b.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(b.id)}
                    aria-current={active}
                    className={`w-full border-b border-rule px-3 py-4 text-left transition-colors duration-fast focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper ${
                      active ? "bg-stamptint" : "hover:bg-tint"
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-medium">{b.name}</span>
                      <span className="label-mono tabular text-ink3">
                        {b.seatLabel}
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

          {selected ? (
            <Detail booking={selected} onDecided={() => void reload()} />
          ) : (
            <div className="border border-dashed border-rule2 px-6 py-16 text-center text-ink2">
              Select a booking to review it.
            </div>
          )}
        </div>
      )}
    </AdminChrome>
  );
}
