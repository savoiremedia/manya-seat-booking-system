"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { StatCard } from "@/components/admin-chrome";
import { SeatGrid, SeatLegend } from "./seat-grid";
import { CheckCircle2, Clock, IndianRupee, Lock } from "lucide-react";
import { browser } from "@/lib/supabase/client";
import { seatsOf, toSeat, type SeatRow, type BookingRow } from "@/lib/db";
import { rupees } from "@/lib/format";
import { useSeatRows } from "@/lib/realtime";
import type { SeatState } from "@/lib/types";

interface EventLite {
  id: string;
  slug: string;
  code: string;
  name: string;
}

export function SeatChart() {
  const params = useSearchParams();
  const slug = params.get("event");

  const [events, setEvents] = useState<EventLite[] | null>(null);
  const [seats, setSeats] = useState<SeatRow[]>([]);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [failed, setFailed] = useState(false);

  const loadBookings = async () => {
    const { data, error } = await browser()
      .from("bookings")
      .select(
        "reference, status, amount, event:event_id(slug), booking_seats(seat:seat_id(code, label))",
      );
    if (error) return false;
    if (data) setBookings(data as unknown as BookingRow[]);
    return true;
  };

  const loadSeats = useCallback(async (eventId: string) => {
    const { data, error } = await browser()
      .from("seats")
      .select("id, event_id, code, row, label, price, status, hold_expires_at")
      .eq("event_id", eventId)
      .order("code");
    if (error) return false;
    setSeats((data as unknown as SeatRow[]) ?? []);
    return true;
  }, []);
  /** booking selected from the chart for deletion */
  const [pendingDelete, setPendingDelete] = useState<{
    reference: string;
    seatLabel: string;
    paid: boolean;
  } | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    let stop = false;
    Promise.all([
      browser().from("event").select("id, slug, code, name").order("id"),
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
        const ok = await loadSeats(ev.id);
        if (!stop && !ok) setFailed(true);
      } catch {
        if (!stop) setFailed(true);
      }
    })();
    return () => {
      stop = true;
    };
  }, [ev?.id, loadSeats]); // eslint-disable-line react-hooks/exhaustive-deps

  const { states } = useSeatRows(ev?.id ?? "", seats);

  if (failed) {
    return (
      <div className="mt-6 rounded-lg border border-destructive px-6 py-10 text-center">
        <p role="alert" className="text-destructive">
          Couldn't load the seat chart — check your connection.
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

  const counts: Record<SeatState, number> = {
    available: 0,
    pending: 0,
    booked: 0,
  };
  seats.forEach((s) => (counts[states[s.code] ?? "available"] += 1));

  const forEvent = bookings.filter((b) => b.event?.slug === ev.slug);
  const revenue = forEvent
    .filter((b) => b.status === "approved")
    .reduce((sum, b) => sum + (b.amount ?? 0), 0);
  const awaiting = forEvent
    .filter((b) => b.status === "pending_review")
    .reduce((sum, b) => sum + (b.amount ?? 0), 0);

  // seat code → its active booking (one active booking per seat is enforced
  // by a partial unique index in the DB)
  const ACTIVE = ["held", "pending_review", "approved"];
  const bookingBySeat = new Map<string, BookingRow>();
  for (const b of forEvent) {
    if (!ACTIVE.includes(b.status)) continue;
    for (const s of seatsOf(b)) {
      if (s.code && !bookingBySeat.has(s.code)) bookingBySeat.set(s.code, b);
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
      await Promise.all([loadBookings(), loadSeats(eventId)]);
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

      <SeatLegend counts={counts} />
      </div>

      <div className="mt-2 rounded-lg border border-border bg-card p-4 sm:p-6">
        <SeatGrid
          rows={(() => [...new Set(seats.map((s) => s.row))].sort())()}
          cols={Math.max(
            0,
            ...seats.map((s) => Number(s.label.replace(/\D/g, ""))),
          )}
          seats={seats.map(toSeat)}
          states={states}
          onSeatClick={(code) => {
            const b = bookingBySeat.get(code);
            if (!b) return;
            setPendingDelete({
              reference: b.reference,
              seatLabel:
                seatsOf(b)
                  .map((s) => s.label)
                  .filter(Boolean)
                  .join(", ") || "—",
              paid: b.status === "approved",
            });
            setDeleteError(null);
          }}
        />
        <p className="label-mono mt-3 text-muted-foreground">
          Booked and waiting seats are clickable — select one to delete its
          booking and free it.
        </p>
      </div>

      {pendingDelete && (
        <div className="mt-6 rounded-lg border border-destructive bg-destructive/10 px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-destructive">
              ⚠ Delete booking {pendingDelete.reference} for seat
              {pendingDelete.seatLabel.includes(",") ? "s" : ""}{" "}
              {pendingDelete.seatLabel}? The seats go back on sale immediately
              and the receipt stops working. This can't be undone.
              {pendingDelete.paid &&
                " This was a paid booking — the customer's seat will be released."}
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
