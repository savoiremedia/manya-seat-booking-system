"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { StatCard } from "@/components/admin-chrome";
import { StallGrid, StallLegend } from "./seat-grid";
import { CheckCircle2, Clock, IndianRupee, Lock } from "lucide-react";
import { browser } from "@/lib/supabase/client";
import { stallTableOf, stallsOf, toStall, type StallRow, type StallTable, type BookingRow } from "@/lib/db";
import { rupees } from "@/lib/format";
import { useStallRows } from "@/lib/realtime";
import type { StallState } from "@/lib/types";

interface EventLite {
  id: string;
  slug: string;
  code: string;
  name: string;
  /** which unit table this event uses — "stalls" (default) or "event2stall" */
  stall_table?: string | null;
}

export function StallChart() {
  const params = useSearchParams();
  const slug = params.get("event");

  const [events, setEvents] = useState<EventLite[] | null>(null);
  const [stalls, setStalls] = useState<StallRow[]>([]);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [failed, setFailed] = useState(false);

  const loadBookings = async () => {
    const { data, error } = await browser()
      .from("bookings")
      .select(
        "reference, status, amount, event:event_id(slug), booking_stalls(stall:stall_id(code, label)), booking_event2stall(stall:event2stall_id(code, label))",
      );
    if (error) return false;
    if (data) setBookings(data as unknown as BookingRow[]);
    return true;
  };

  const loadStalls = useCallback(async (eventId: string, table: StallTable = "stalls") => {
    const { data, error } = await browser()
      .from(table)
      .select("id, event_id, code, row, label, price, status, hold_expires_at")
      .eq("event_id", eventId)
      .order("code");
    if (error) return false;
    setStalls((data as unknown as StallRow[]) ?? []);
    return true;
  }, []);
  /** booking selected from the chart for deletion */
  const [pendingDelete, setPendingDelete] = useState<{
    reference: string;
    stallLabel: string;
    paid: boolean;
  } | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    let stop = false;
    Promise.all([
      browser().from("event").select("id, slug, code, name, stall_table").order("id"),
      loadBookings(),
    ])
      .then(([evs, bksOk]) => {
        if (stop) return;
        if (evs.error || !bksOk) {
          setFailed(true);
          return;
        }
        setEvents(evs.data as unknown as EventLite[]);
      })
      .catch(() => {
        if (!stop) setFailed(true);
      });
    return () => {
      stop = true;
    };
  }, []);

  const ev = events?.find((e) => e.slug === slug) ?? events?.[0] ?? null;

  useEffect(() => {
    if (!ev) return;
    let stop = false;
    (async () => {
      try {
        const ok = await loadStalls(ev.id, stallTableOf(ev));
        if (!stop && !ok) setFailed(true);
      } catch {
        if (!stop) setFailed(true);
      }
    })();
    return () => {
      stop = true;
    };
  }, [ev?.id, loadStalls]); // eslint-disable-line react-hooks/exhaustive-deps

  const { states } = useStallRows(ev?.id ?? "", stalls, stallTableOf(ev));

  if (failed) {
    return (
      <div className="mt-6 rounded-lg border border-destructive px-6 py-10 text-center">
        <p role="alert" className="text-destructive">
          Couldn&apos;t load the stall chart — check your connection.
        </p>
      </div>
    );
  }

  if (!ev) {
    return (
      <div
        className="mt-6 h-64 w-full animate-pulse rounded-lg bg-muted"
        role="status"
      />
    );
  }

  const eventId = ev.id;

  const counts: Record<StallState, number> = {
    available: 0,
    pending: 0,
    booked: 0,
  };
  stalls.forEach((s) => (counts[states[s.code] ?? "available"] += 1));

  const forEvent = bookings.filter((b) => b.event?.slug === ev.slug);
  const revenue = forEvent
    .filter((b) => b.status === "approved")
    .reduce((sum, b) => sum + (b.amount ?? 0), 0);
  const awaiting = forEvent
    .filter((b) => b.status === "pending_review")
    .reduce((sum, b) => sum + (b.amount ?? 0), 0);

  // stall code → its active booking (one active booking per stall is enforced
  // by a partial unique index in the DB)
  const ACTIVE = ["held", "pending_review", "approved"];
  const bookingByStall = new Map<string, BookingRow>();
  for (const b of forEvent) {
    if (!ACTIVE.includes(b.status)) continue;
    for (const s of stallsOf(b)) {
      if (s.code && !bookingByStall.has(s.code)) bookingByStall.set(s.code, b);
    }
  }

  async function deleteBooking() {
    if (!pendingDelete || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const res = await fetch(
        `/api/admin/bookings/${pendingDelete.reference}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setDeleteError(
          (data.error ?? "").includes("booking_not_found")
            ? "This booking is already gone — the chart will refresh."
            : "Couldn't delete that booking — try again.",
        );
        return;
      }
      setPendingDelete(null);
      await Promise.all([loadBookings(), loadStalls(eventId)]);
    } catch {
      setDeleteError("Network error — the booking wasn't deleted. Try again.");
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <>
      {/* event switcher — pill rail */}
      <div className=" flex flex-wrap gap-2">
        {events!.map((e) => (
          <a
            key={e.id}
            href={`/admin/seats?event=${e.slug}`}
            aria-current={e.slug === ev.slug ? "page" : undefined}
            className={`label-mono rounded-full border px-3.5 py-1.5 transition-colors duration-fast ${
              e.slug === ev.slug
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:border-foreground hover:text-foreground"
            }`}
          >
            {e.code} · {e.name}
          </a>
        ))}
      
      </div>

      {/* quick stats */}
      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Lock} label="Booked" value={String(counts.booked)} />
        <StatCard icon={Clock} label="Waiting" value={String(counts.pending)} />
        <StatCard
          icon={CheckCircle2}
          label="Free"
          value={String(counts.available)}
        />
        <StatCard
          icon={IndianRupee}
          label="Confirmed value"
          value={rupees(revenue)}
        />
      </div>
      <div className="flex justify-between items-center gap-2 flex-wrap mt-5">

      <p className="label-mono  text-muted-foreground">
        Awaiting verification value: {rupees(awaiting)}
      </p>

      <StallLegend counts={counts} />
      </div>

      <div className="mt-2 rounded-lg border border-border bg-card p-4 sm:p-6">
        <StallGrid
          stalls={stalls.map(toStall)}
          states={states}
          onStallClick={(code) => {
            const b = bookingByStall.get(code);
            if (!b) return;
            setPendingDelete({
              reference: b.reference,
              stallLabel:
                stallsOf(b)
                  .map((s) => s.label)
                  .filter(Boolean)
                  .join(", ") || "—",
              paid: b.status === "approved",
            });
            setDeleteError(null);
          }}
        />
        <p className="label-mono mt-3 text-muted-foreground">
          Booked and waiting stalls are clickable — select one to delete its
          booking and free it.
        </p>
      </div>

      {pendingDelete && (
        <div className="mt-6 rounded-lg border border-destructive bg-destructive/10 px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-destructive">
              ⚠ Delete booking {pendingDelete.reference} for table
              {pendingDelete.stallLabel.includes(",") ? "s" : ""}{" "}
              {pendingDelete.stallLabel}? The tables go back on sale immediately
              and the receipt stops working. This can't be undone.
              {pendingDelete.paid &&
                " This was a paid booking — the customer's table will be released."}
            </span>
            <button
              type="button"
              onClick={() => void deleteBooking()}
              disabled={deleteBusy}
              aria-busy={deleteBusy}
              className="label-mono text-white cursor-pointer rounded-full bg-destructive px-4 py-2 text-destructive-foreground transition-colors duration-fast hover:bg-ink disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-destructive focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            >
              {deleteBusy ? "Deleting…" : "Yes, delete booking"}
            </button>
            <button
              type="button"
              onClick={() => setPendingDelete(null)}
              className="label-mono text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Keep reviewing
            </button>
          </div>
          {deleteError && (
            <p role="alert" className="mt-2 text-xs text-destructive">
              {deleteError}
            </p>
          )}
        </div>
      )}
    </>
  );
}
