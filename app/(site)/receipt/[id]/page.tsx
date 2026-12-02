"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { rupees, shortTime } from "@/lib/format";
import type { Booking, EventDoc, Stall } from "@/lib/types";
import { OrganizerContact } from "@/components/organizer-contact";
import { ChevronLeft } from "lucide-react";

interface Payload {
  booking: Booking;
  event: EventDoc;
  stalls: Stall[];
}

function ReceiptInner() {
  const { id } = useParams<{ id: string }>();
  const [payload, setPayload] = useState<Payload | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let stop = false;
    fetch(`/api/bookings/${id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data: Payload) => {
        if (!stop) setPayload(data);
      })
      .catch(() => {
        if (!stop) setMissing(true);
      });
    return () => {
      stop = true;
    };
  }, [id]);

  const booking = payload?.booking;
  const ev = payload?.event;
  const stalls = payload?.stalls;
  const stallValue = (stalls ?? []).map((s) => s.label).join(", ");
  const tableValue = (stalls ?? []).map((s) => s.tables).join(", ");
  const tableCount = (stalls ?? []).reduce((n, s) => n + s.tables, 0);

  if (!payload && !missing) {
    return (
      <div className="mx-auto w-full max-w-2xl px-5 pt-10 pb-20 sm:px-8">
        <div
          className="h-8 w-32 animate-pulse bg-tint"
          role="status"
          aria-label="Loading receipt"
        />
        <div className="mt-6 h-96 w-full animate-pulse bg-tint" />
      </div>
    );
  }

  if (
    missing ||
    !booking ||
    !ev ||
    !stalls ||
    booking.status !== "approved"
  ) {
    return (
      <div className="mx-auto w-full max-w-xl px-5 py-24 sm:px-8">
        <p className="label-mono text-alarm">No receipt to show</p>
        <h1 className="mt-4 text-3xl">This booking isn&apos;t confirmed yet.</h1>
        <p className="mt-4 text-ink2">
          Receipts appear once the payment is verified by the Event By Manya.
        </p>
        <Link
          href="/lookup"
          className="label-mono mt-6 inline-block border border-rule2 px-4 py-3 hover:border-ink"
        >
          Check my bookings
        </Link>
      </div>
    );
  }

  const rows: [string, string][] = [
    ["Event", ev.name],
    ["Date", `${ev.date} · ${ev.time}`],
    ["Venue", `${ev.venue}, ${ev.city}`],
    [
      tableCount === 1 ? "Table" : "Tables",
      tableValue,
    ],
    ["Exhibitor", booking.name],
    ["Firm", booking.firmName ?? "—"],
    ["Product", booking.product ?? "—"],
    ["Contact", booking.email ? `${booking.phone} · ${booking.email}` : booking.phone],
    ["Paid", rupees(booking.amount)],
    ["Verified", booking.decidedAt ? shortTime(booking.decidedAt) : "—"],
  ];

  // remaining balance — only advance (part-paid) bookings have one
  const total = stalls.reduce((n, s) => n + s.price, 0);
  const balance = Math.max(0, total - booking.amount);

  return (
    <div className="mx-auto w-full max-w-2xl px-5 pt-10 pb-20 sm:px-8">
      <div className="no-print flex flex-wrap items-baseline justify-between gap-3">
        <Link href="/lookup" className="label-mono inline-flex items-center text-ink3 hover:text-ink">
          <ChevronLeft /> My bookings
        </Link>
        {balance > 0 && (
          <Link
            href={`/booking/${booking.id}/status`}
            className="label-mono rounded-full bg-ink px-4 py-2 text-paper transition-colors duration-fast hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-px"
          >
            Pay remaining {rupees(balance)} →
          </Link>
        )}
        <button
          type="button"
          onClick={() => window.print()}
          className="label-mono rounded-full cursor-pointer border border-rule2 px-4 py-2 transition-colors duration-fast hover:border-ink hover:bg-ink hover:text-paper focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
        >
          Print / Save PDF
        </button>
      </div>

      {/* ── The ticket stub ─────────────────────────────── */}
      <article className="mt-6  bg-surface shadow-lift ">
        <div className="flex items-baseline justify-between border-b border-ink px-6 py-4">
          <span className="label-mono text-ink3">Event By Manya · Receipt</span>
          <span className="label-mono tabular text-stamp">
            {booking.receiptNo}
          </span>
        </div>

        <div className="px-6 pt-7 pb-6 ">
          <p className="label-mono text-ink3">
            Admit {tableCount}
          </p>
          <h1 className="mt-2 text-3xl font-medium sm:text-4xl">{ev.name}</h1>

          <div className="mt-7 grid grid-cols-2 gap-6 border-y border-rule py-6 sm:grid-cols-3">
            <div>
              <p className="label-mono text-ink3">
                {tableCount === 1 ? "Table" : "Tables"}
              </p>
              <p
                className={`font-heading leading-tight ${
                  tableValue.length > 14
                    ? "text-2xl"
                    : tableValue.length > 6
                      ? "text-3xl"
                      : "text-4xl"
                }`}
              >
                {tableValue}
              </p>
            </div>
            <div>
              <p className="label-mono text-ink3">Stall</p>
              <p className="font-heading text-4xl leading-none">
                {stallValue}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <p className="label-mono text-ink3">Amount</p>
              <p className="tabular font-heading text-4xl leading-none">
                {rupees(booking.amount)}
              </p>
            </div>
          </div>

          <dl className="mt-6 grid gap-x-10 gap-y-3 sm:grid-cols-2">
            {rows.map(([k, v]) => (
              <div
                key={k}
                className="flex items-baseline justify-between gap-4 border-b border-rule pb-2"
              >
                <dt className="label-mono shrink-0 text-ink3">{k}</dt>
                {/* timestamps render client-side only — the clock skew between
                    server and client must not paint a text mismatch */}
                <dd className="tabular truncate text-right text-sm" suppressHydrationWarning>
                  {v}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {/* perforation */}
        <div className="perf-b h-3 w-full" aria-hidden />

        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
          <p className="label-mono text-book">✓ Verified</p>
          <p className="label-mono tabular text-ink3">{booking.id.toUpperCase()}</p>
        </div>
      </article>

      <OrganizerContact />

      <p className="no-print mt-6 text-sm text-ink3">
        Show this at the gate with a photo ID.
        {booking.email
          ? ` A copy has been emailed to ${booking.email}.`
          : " No email was provided — keep this receipt saved or printed."}
      </p>
    </div>
  );
}

const ReceiptFallback = () => (
  <div className="mx-auto w-full max-w-2xl px-5 pt-10 pb-20 sm:px-8">
    <div
      className="h-8 w-32 animate-pulse bg-tint"
      role="status"
      aria-label="Loading receipt"
    />
    <div className="mt-6 h-96 w-full animate-pulse bg-tint" />
  </div>
);

export default function ReceiptPage() {
  return (
    <Suspense fallback={<ReceiptFallback />}>
      <ReceiptInner />
    </Suspense>
  );
}
