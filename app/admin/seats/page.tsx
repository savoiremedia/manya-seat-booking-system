"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AdminChrome } from "@/components/admin-chrome";
import { Legend, SeatMap } from "@/components/seat-map";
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

function Chart() {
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
      <div className="mt-10 border border-alarm px-6 py-10 text-center">
        <p role="alert" className="text-alarm">
          Couldn't load the seat chart — check your connection.
        </p>
      </div>
    );
  }

  if (!ev) {
    return (
      <div className="mt-8 h-64 w-full animate-pulse bg-tint" role="status" />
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
      <div className="mt-8 flex flex-wrap items-baseline justify-between gap-4 border-b border-rule pb-3">
        <div className="flex flex-wrap gap-5">
          {events!.map((e) => (
            <a
              key={e.id}
              href={`/admin/seats?event=${e.slug}`}
              aria-current={e.slug === ev.slug ? "page" : undefined}
              className={`label-mono pb-1 transition-colors duration-fast ${
                e.slug === ev.slug
                  ? "border-b-2 border-stamp text-ink"
                  : "border-b-2 border-transparent text-ink3 hover:text-ink"
              }`}
            >
              {e.code} · {e.name}
            </a>
          ))}
        </div>
        <p className="label-mono text-ink3">{seats.length} seats</p>
      </div>

      {/* Stats ledger */}
      <dl className="grid grid-cols-2 border-b border-rule sm:grid-cols-4">
        {[
          ["Booked", String(counts.booked), "text-book"],
          ["Waiting", String(counts.pending), "text-wait"],
          ["Free", String(counts.available), ""],
          ["Confirmed value", rupees(revenue), "tabular"],
        ].map(([k, v, cls]) => (
          <div key={k} className="border-r border-rule px-4 py-5 last:border-r-0">
            <dt className="label-mono text-ink3">{k}</dt>
            <dd className={`mt-1.5 text-2xl font-medium ${cls}`}>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="label-mono mt-3 text-ink3">
        Awaiting verification value: {rupees(awaiting)}
      </p>

      <div className="mt-10 border border-rule bg-surface p-5 sm:p-8">
        <SeatMap
          rows={(() => [...new Set(seats.map((s) => s.row))].sort())()}
          cols={Math.max(0, ...seats.map((s) => Number(s.label.replace(/\D/g, ""))))}
          seats={seats.map(toSeat)}
          states={states}
          onSelect={() => {}}
          readOnly
        />
      </div>

      <div className="mt-6 border-t border-rule pt-6">
        <Legend counts={counts} />
      </div>
    </>
  );
}

export default function AdminSeatsPage() {
  return (
    <AdminChrome>
      <Suspense
        fallback={
          <div
            className="mt-8 h-64 w-full animate-pulse bg-tint"
            role="status"
            aria-label="Loading seat chart"
          />
        }
      >
        <Chart />
      </Suspense>
    </AdminChrome>
  );
}
