"use client";

import { useState } from "react";
import { rupees, shortTime } from "@/lib/format";
import { Proof } from "./proof";
import type { QueueRow } from "./use-queue";

export function Detail({
  booking,
  onDecided,
}: {
  booking: QueueRow;
  onDecided: () => void;
}) {
  const [note, setNote] = useState("");
  const [confirmReject, setConfirmReject] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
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

  async function removeBooking() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/bookings/${booking.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(
          (data.error ?? "").includes("booking_not_found")
            ? "This booking is already gone — the queue will refresh."
            : "Couldn't delete that booking — try again.",
        );
        return;
      }
      setConfirmDelete(false);
      onDecided();
    } catch {
      setError("Network error — the booking wasn't deleted. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-3xl border border-ink bg-surface shadow-lift">
      <div className="flex items-baseline justify-between border-b border-rule bg-ink px-5 py-3 text-paper">
        <span className="label-mono text-paper/80">Review</span>
        <span className="label-mono tabular text-paper">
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
            ["Exhibitor", booking.name],
            ["Firm", booking.firmName ?? "—"],
            ["Product", booking.product ?? "—"],
            ["Email", booking.email ?? "—"],
            ["Phone", booking.phone],
            ["Event", booking.eventName],
            ["Table", booking.stallLabel],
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
          className="mt-1.5 w-full rounded-lg border border-rule2 bg-paper px-3.5 py-2.5 outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp"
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
            className="label-mono rounded-full bg-book px-5 py-3 text-paper transition-all duration-fast ease-ledger hover:bg-ink focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:translate-y-px disabled:opacity-60"
          >
            {busy ? "Saving…" : "✓ Confirm & send receipt"}
          </button>

          {confirmReject ? (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-alarm bg-stamptint/50 px-4 py-2">
              <span className="text-sm text-alarm">
                Reject and free table {booking.stallLabel}?
              </span>
              <button
                type="button"
                onClick={() => void decide("reject")}
                disabled={busy}
                className="label-mono rounded-full bg-alarm px-4 py-2 text-paper transition-colors duration-fast hover:bg-ink disabled:opacity-60"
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
              className="label-mono rounded-full border border-alarm px-5 py-3 text-alarm transition-colors duration-fast hover:bg-alarm hover:text-paper focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              ✕ Reject
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-3">
          {confirmDelete ? (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-alarm bg-stamptint/50 px-4 py-2">
              <span className="text-sm text-alarm">
                ⚠ Delete this booking? The tables go back on sale immediately
                and the receipt stops working. This can't be undone.
              </span>
              {booking.status === "approved" && (
                <span className="text-sm text-alarm">
                  This was a paid booking — the customer's table will be
                  released.
                </span>
              )}
              <button
                type="button"
                onClick={() => void removeBooking()}
                disabled={busy}
                className="label-mono rounded-full bg-alarm px-4 py-2 text-paper transition-colors duration-fast hover:bg-ink disabled:opacity-60"
              >
                Yes, delete booking
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="label-mono text-ink3 underline underline-offset-4 hover:text-ink"
              >
                Keep reviewing
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="label-mono rounded-full border border-ink px-5 py-3 text-ink transition-colors duration-fast hover:bg-ink hover:text-paper focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              Delete booking
            </button>
          )}
        </div>
        <p className="mt-3 text-xs text-ink3">
          Confirming marks the table booked and emails the receipt. Rejecting
          returns the table to blue and tells the customer why.
        </p>
      </div>
    </div>
  );
}
