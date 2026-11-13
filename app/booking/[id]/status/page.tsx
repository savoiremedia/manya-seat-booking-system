"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { rupees, shortTime } from "@/lib/format";
import type { Booking, BookingStatus, EventDoc, Seat } from "@/lib/types";

const STEPS = [
  { key: "held", n: "01", label: "Seats held" },
  { key: "pending_review", n: "02", label: "Screenshot submitted" },
  { key: "approved", n: "03", label: "Admin verified" },
  { key: "receipt", n: "04", label: "Receipt issued" },
] as const;

const COPY: Record<
  BookingStatus,
  { title: string; body: string; tone: string }
> = {
  held: {
    title: "Seat waiting for your payment",
    body: "Scan the QR, pay, and upload the screenshot. Your hold expires when the countdown ends.",
    tone: "text-wait",
  },
  pending_review: {
    title: "Screenshot received — under review",
    body: "Our team is checking the payment now. The seats stay grey until they confirm it.",
    tone: "text-wait",
  },
  approved: {
    title: "Payment confirmed — you're in",
    body: "The seats are locked in and green on the map. Your receipt is ready to view or print.",
    tone: "text-book",
  },
  rejected: {
    title: "We couldn't match that payment",
    body: "The screenshot didn't match the amount or reference. The seats went back to the pool — try again if they're still free.",
    tone: "text-alarm",
  },
  expired: {
    title: "This hold expired",
    body: "The seats were released because the payment wasn't submitted in time. You can pick them again if they're free.",
    tone: "text-alarm",
  },
};

function stepIndex(status: BookingStatus): number {
  if (status === "held") return 0;
  if (status === "pending_review") return 1;
  if (status === "approved") return 2;
  return status === "rejected" ? 1 : 0;
}

interface Payload {
  booking: Booking;
  event: EventDoc;
  seats: Seat[];
}

function StatusInner() {
  const { id } = useParams<{ id: string }>();
  const [payload, setPayload] = useState<Payload | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    async function load() {
      try {
        const res = await fetch(`/api/bookings/${id}`, { cache: "no-store" });
        if (!res.ok) throw new Error("not found");
        const data = (await res.json()) as Payload;
        if (stop) return;
        setPayload(data);
        // keep polling while the booking can still change on its own
        const live =
          data.booking.status === "held" ||
          data.booking.status === "pending_review";
        if (!live && timer) {
          clearInterval(timer);
          timer = null;
        }
      } catch {
        if (!stop) setMissing(true);
      }
    }

    void load();
    timer = setInterval(() => {
      void load();
    }, 4000);

    return () => {
      stop = true;
      if (timer) clearInterval(timer);
    };
  }, [id]);

  const booking = payload?.booking;
  const ev = payload?.event;
  const seats = payload?.seats;
  const seatLabel = (seats ?? []).map((s) => s.label).join(", ");

  if (missing && !payload) {
    return (
      <div className="mx-auto w-full max-w-xl px-5 py-24 sm:px-8">
        <p className="label-mono text-alarm">Booking not found</p>
        <h1 className="mt-4 text-3xl">Nothing under that reference.</h1>
        <Link
          href="/lookup"
          className="label-mono mt-6 inline-block border border-rule2 px-4 py-3 hover:border-ink"
        >
          Look it up by phone
        </Link>
      </div>
    );
  }

  if (!booking || !ev || !seats) {
    return (
      <div className="mx-auto w-full max-w-3xl px-5 pt-10 pb-20 sm:px-8">
        <div
          className="h-8 w-40 animate-pulse bg-tint"
          role="status"
          aria-label="Loading status"
        />
        <div className="mt-6 h-32 w-full animate-pulse bg-tint" />
      </div>
    );
  }

  const copy = COPY[booking.status];
  const current = stepIndex(booking.status);
  const done = booking.status === "approved";

  return (
    <div className="mx-auto w-full max-w-3xl px-5 pt-10 pb-20 sm:px-8">
      <Link
        href={`/events/${ev.id}`}
        className="label-mono text-ink3 hover:text-ink"
      >
        ← {ev.name}
      </Link>

      <div className="mt-6 border-b border-ink pb-6">
        <p className="label-mono text-stamp">Step 4 of 4 · Status</p>
        <h1 className={`mt-3 text-3xl font-medium sm:text-4xl ${copy.tone}`}>
          {copy.title}
        </h1>
        <p className="mt-4 max-w-xl text-ink2">{copy.body}</p>
      </div>

      {/* Ticket summary — a ledger row */}
      <dl className="grid grid-cols-2 gap-x-8 border-b border-rule py-6 sm:grid-cols-4">
        {[
          [seats.length === 1 ? "Seat" : "Seats", seatLabel],
          ["Paid", rupees(booking.amount)],
          ["Status", booking.status.replace("_", " ")],
          ["Ref", booking.id.toUpperCase()],
        ].map(([k, v]) => (
          <div key={k} className="py-1">
            <dt className="label-mono text-ink3">{k}</dt>
            <dd className="tabular mt-1 text-base font-medium capitalize">
              {v}
            </dd>
          </div>
        ))}
      </dl>

      {/* Timeline */}
      <ol className="mt-10">
        {STEPS.map((s, i) => {
          const state =
            i < current ? "done" : i === current ? "now" : "todo";
          return (
            <li
              key={s.key}
              className="grid grid-cols-[3rem_1fr_auto] items-baseline gap-4 border-b border-rule py-4"
            >
              <span
                className={`label-mono ${
                  state === "todo" ? "text-ink3" : "text-stamp"
                }`}
              >
                {s.n}
              </span>
              <span
                className={
                  state === "todo" ? "text-ink3" : "font-medium text-ink"
                }
              >
                {s.label}
              </span>
              <span className="label-mono text-ink3">
                {state === "done"
                  ? "Done"
                  : state === "now"
                    ? "Now"
                    : "—"}
              </span>
            </li>
          );
        })}
      </ol>

      {booking.decidedAt && (
        <p className="label-mono mt-4 text-ink3">
          Checked {shortTime(booking.decidedAt)}
          {booking.decisionNote ? ` · “${booking.decisionNote}”` : ""}
        </p>
      )}

      <div className="mt-10 flex flex-wrap gap-3">
        {booking.status === "held" && (
          <Link
            href={`/booking/${booking.id}`}
            className="label-mono bg-ink px-5 py-3 text-paper transition-all duration-fast hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-px"
          >
            Back to payment →
          </Link>
        )}
        {done && (
          <Link
            href={`/receipt/${booking.id}`}
            className="label-mono bg-ink px-5 py-3 text-paper transition-all duration-fast hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-px"
          >
            View receipt →
          </Link>
        )}
        {(booking.status === "rejected" || booking.status === "expired") && (
          <Link
            href={`/events/${ev.id}`}
            className="label-mono bg-ink px-5 py-3 text-paper transition-all duration-fast hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-px"
          >
            Pick your seats again →
          </Link>
        )}
        <Link
          href="/lookup"
          className="label-mono border border-rule2 px-5 py-3 text-ink2 transition-colors duration-fast hover:border-ink hover:text-ink"
        >
          All my bookings
        </Link>
      </div>

      <p className="mt-8 text-sm text-ink3">
        This page updates on its own — leave it open while we check.
        {booking.emailSentAt && " A copy of the receipt is in your inbox."}
      </p>
    </div>
  );
}

const StatusFallback = () => (
  <div className="mx-auto w-full max-w-3xl px-5 pt-10 pb-20 sm:px-8">
    <div
      className="h-8 w-40 animate-pulse bg-tint"
      role="status"
      aria-label="Loading status"
    />
    <div className="mt-6 h-32 w-full animate-pulse bg-tint" />
  </div>
);

export default function StatusPage() {
  return (
    <Suspense fallback={<StatusFallback />}>
      <StatusInner />
    </Suspense>
  );
}
