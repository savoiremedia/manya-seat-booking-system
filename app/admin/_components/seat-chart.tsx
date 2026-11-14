"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { StatCard } from "@/components/admin-chrome";
import { Legend, SeatMap } from "@/components/seat-map";
import { CheckCircle2, Clock, IndianRupee, Lock } from "lucide-react";
import { browser } from "@/lib/supabase/client";
import { toSeat, type SeatRow, type BookingRow } from "@/lib/db";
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

  useEffect(() => {
    let stop = false;
    Promise.all([
      browser()
        .from("event")
        .select("id, slug, code, name")
        .order("id"),
      browser()
        .from("bookings")
        .select("status, amount, event:event_id(slug)"),
    ])
      .then(([evs, bks]) => {
        if (stop) return;
        if (evs.error || bks.error) {
          setFailed(true);
          return;
        }
        setEvents(evs.data as unknown as EventLite[]);
        setBookings(bks.data as unknown as BookingRow[]);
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
        const { data, error } = await browser()
          .from("seats")
          .select("id, event_id, code, row, label, price, status, hold_expires_at")
          .eq("event_id", ev.id)
          .order("code");
        if (stop) return;
        if (error) {
          setFailed(true);
          return;
        }
        setSeats((data as unknown as SeatRow[]) ?? []);
      } catch {
        if (!stop) setFailed(true);
      }
    })();
    return () => {
      stop = true;
    };
  }, [ev?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const { states } = useSeatRows(ev?.id ?? "", seats);

  if (failed) {
    return (
      <div className="mt-6 rounded-3xl border border-alarm px-6 py-10 text-center">
        <p role="alert" className="text-alarm">
          Couldn't load the seat chart — check your connection.
        </p>
      </div>
    );
  }

  if (!ev) {
    return (
      <div className="mt-6 h-64 w-full animate-pulse rounded-3xl bg-tint" role="status" />
    );
  }

  const counts: Record<SeatState, number> = { available: 0, pending: 0, booked: 0 };
  seats.forEach((s) => (counts[states[s.code] ?? "available"] += 1));

  const forEvent = bookings.filter((b) => b.event?.slug === ev.slug);
  const revenue = forEvent
    .filter((b) => b.status === "approved")
    .reduce((sum, b) => sum + (b.amount ?? 0), 0);
  const awaiting = forEvent
    .filter((b) => b.status === "pending_review")
    .reduce((sum, b) => sum + (b.amount ?? 0), 0);

  return (
    <>
      {/* event switcher — pill rail */}
      <div className="mt-6 flex flex-wrap gap-2">
        {events!.map((e) => (
          <a
            key={e.id}
            href={`/admin/seats?event=${e.slug}`}
            aria-current={e.slug === ev.slug ? "page" : undefined}
            className={`label-mono rounded-full border px-3.5 py-1.5 transition-colors duration-fast ${
              e.slug === ev.slug
                ? "border-ink bg-ink text-paper"
                : "border-rule2 bg-surface text-ink2 hover:border-ink hover:text-ink"
            }`}
          >
            {e.code} · {e.name}
          </a>
        ))}
        <span className="label-mono inline-flex items-center rounded-full border border-rule bg-surface px-3.5 py-1.5 text-ink3">
          {seats.length} seats
        </span>
      </div>

      {/* quick stats */}
      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Lock} label="Booked" value={String(counts.booked)} tone="text-book" />
        <StatCard icon={Clock} label="Waiting" value={String(counts.pending)} />
        <StatCard icon={CheckCircle2} label="Free" value={String(counts.available)} />
        <StatCard icon={IndianRupee} label="Confirmed value" value={rupees(revenue)} />
      </div>
      <p className="label-mono mt-3 text-ink3">
        Awaiting verification value: {rupees(awaiting)}
      </p>

      <div className="mt-6 rounded-3xl border border-rule2 bg-surface p-4 shadow-lift sm:p-6">
        <SeatMap
          rows={(() => [...new Set(seats.map((s) => s.row))].sort())()}
          cols={Math.max(0, ...seats.map((s) => Number(s.label.replace(/\D/g, ""))))}
          seats={seats.map(toSeat)}
          states={states}
          onSelect={() => {}}
          readOnly
        />
      </div>

      <div className="mt-6">
        <Legend counts={counts} />
      </div>
    </>
  );
}
