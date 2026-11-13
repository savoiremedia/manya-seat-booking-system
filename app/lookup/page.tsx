"use client";

import Link from "next/link";
import { useState } from "react";
import { rupees, shortTime } from "@/lib/format";
import type { Booking, BookingStatus } from "@/lib/types";

const STATUS_TEXT: Record<BookingStatus, [string, string]> = {
  held: ["Held", "text-wait"],
  pending_review: ["Under review", "text-wait"],
  approved: ["Confirmed", "text-book"],
  rejected: ["Not matched", "text-alarm"],
  expired: ["Expired", "text-alarm"],
};

interface Result extends Booking {
  seatLabel: string;
  eventName: string;
  eventDate: string;
}

export default function LookupPage() {
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState(false);
  const [touched, setTouched] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [failed, setFailed] = useState(false);

  const q = query.trim();

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!q) return;
    setSearched(true);
    setFailed(false);
    setSearching(true);
    try {
      const res = await fetch(`/api/lookup?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error("lookup failed");
      const data = (await res.json()) as { results: Result[] };
      setResults(data.results);
    } catch {
      setResults(null);
      setFailed(true);
    } finally {
      setSearching(false);
    }
  }

  function clear() {
    setQuery("");
    setSearched(false);
    setTouched(false);
    setResults(null);
    setFailed(false);
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-5 pt-10 pb-20 sm:px-8">
      <div className="border-b border-ink pb-6">
        <p className="label-mono text-stamp">My bookings</p>
        <h1 className="mt-3 text-3xl font-medium sm:text-4xl">
          Find your ticket
        </h1>
        <p className="mt-4 text-ink2">
          Enter the phone number you booked with, or your booking reference.
          Email works too.
        </p>
      </div>

      <form onSubmit={search} className="mt-8 flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <label htmlFor="q" className="label-mono block text-ink2">
            Phone, email, or reference
          </label>
          <input
            id="q"
            type="text"
            inputMode="tel"
            autoComplete="tel"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setTouched(false);
            }}
            placeholder="+91 98123 45678"
            className={`mt-1.5 w-full border bg-paper px-3 py-3 text-base outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp ${
              touched && !q ? "border-alarm" : "border-rule2"
            }`}
          />
          {/* reserved so showing the message can't move the Search button */}
          <div className="mt-1.5 min-h-4">
            {touched && !q && (
              <p className="text-xs text-alarm">
                Type a phone number, email, or a booking reference first.
              </p>
            )}
          </div>
        </div>
        <button
          type="submit"
          disabled={searching}
          aria-busy={searching}
          className="label-mono self-end bg-ink px-6 py-3.5 text-paper transition-all duration-fast hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-px disabled:opacity-60 sm:mt-6"
        >
          {searching ? "Searching…" : "Search"}
        </button>
      </form>

      {/* Results / empty / error states */}
      <div className="mt-10">
        {!searched && (
          <div className="border-t border-rule pt-8">
            <p className="text-ink2">
              Nothing searched yet. Your bookings will list here with their
              seat, status, and receipt.
            </p>
          </div>
        )}

        {searching && (
          <div className="border-t border-rule pt-8" role="status">
            <div className="h-16 w-full animate-pulse bg-tint" />
            <span className="sr-only">Searching your bookings…</span>
          </div>
        )}

        {failed && !searching && (
          <div className="border-t border-rule pt-8">
            <p role="alert" className="text-alarm">
              We couldn't run that search — check your connection and try
              again.
            </p>
            <button
              type="button"
              onClick={() => setFailed(false)}
              className="label-mono mt-4 border border-rule2 px-4 py-2.5 transition-colors duration-fast hover:border-ink"
            >
              Dismiss
            </button>
          </div>
        )}

        {searched && !searching && !failed && results?.length === 0 && (
          <div className="border-t border-rule pt-8">
            <p className="text-ink2">
              No bookings match <span className="text-ink">“{query}”</span>.
            </p>
            <button
              type="button"
              onClick={clear}
              className="label-mono mt-4 border border-rule2 px-4 py-2.5 transition-colors duration-fast hover:border-ink"
            >
              Clear search
            </button>
          </div>
        )}

        {results && results.length > 0 && (
          <ul>
            {results.map((b) => {
              const [label, tone] = STATUS_TEXT[b.status];
              return (
                <li key={b.id}>
                  <Link
                    href={
                      b.status === "approved"
                        ? `/receipt/${b.id}`
                        : `/booking/${b.id}/status`
                    }
                    className="group grid gap-3 border-b border-rule py-5 transition-colors duration-fast hover:bg-tint focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper sm:grid-cols-[1fr_auto] sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-baseline gap-x-3">
                        <h2 className="text-lg font-medium group-hover:text-stamp">
                          {b.eventName}
                        </h2>
                        <span className="label-mono text-ink3">
                          {b.seatLabel}
                        </span>
                      </div>
                      <p className="label-mono mt-2 text-ink2">
                        {b.eventDate} · {b.id.toUpperCase()}
                        {b.receiptNo ? ` · ${b.receiptNo}` : ""}
                        {b.submittedAt ? ` · ${shortTime(b.submittedAt)}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-6 sm:justify-end">
                      <span className={`label-mono ${tone}`}>{label}</span>
                      <span className="tabular font-medium">
                        {rupees(b.amount)}
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
