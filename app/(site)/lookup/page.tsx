"use client";

import Link from "next/link";
import { useState } from "react";
import { Search, Ticket, Mail, HelpCircle, CheckCircle2, Clock, AlertCircle } from "lucide-react";
import { rupees, shortTime } from "@/lib/format";
import type { Booking, BookingStatus } from "@/lib/types";

const STATUS_TEXT: Record<BookingStatus, [string, string]> = {
  held: ["Held (Unpaid)", "text-amber-700 bg-amber-50 border-amber-200"],
  pending_review: ["Under Review", "text-amber-700 bg-amber-50 border-amber-200"],
  approved: ["Confirmed", "text-emerald-700 bg-emerald-50 border-emerald-200"],
  rejected: ["Payment Not Matched", "text-red-700 bg-red-50 border-red-200"],
  expired: ["Hold Expired", "text-slate-600 bg-slate-100 border-slate-200"],
};

interface Result extends Booking {
  stallLabel: string;
  eventName: string;
  eventDate: string;
  /** package total = Σ stall prices (for the remaining-balance check) */
  total: number;
}

const STEPS = [
  { n: "01", title: "Find your booking", desc: "Search using your phone number or email ID" },
  { n: "02", title: "Check verification status", desc: "View real-time updates on your screenshot verification" },
  { n: "03", title: "Access digital ticket", desc: "View, download, or print your verified entry pass" },
];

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
      const res = await fetch(`/api/lookup?q=${encodeURIComponent(q)}`, {
        cache: "no-store",
      });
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
    <div className="py-12 sm:py-16 bg-slate-50 min-h-screen">
      <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
          {/* Left Column: Heading & Guide */}
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              <Ticket className="size-3.5" />
              <span>Ticket Verification Portal</span>
            </div>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Find Your Booking & Ticket
            </h1>
            <p className="mt-3 text-base text-slate-600 leading-relaxed">
              Retrieve your booking status, confirmed table reservations, and official digital receipts.
            </p>

            <div className="mt-8 space-y-4">
              {STEPS.map((s) => (
                <div
                  key={s.n}
                  className="flex items-start gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-xs font-bold text-indigo-600">
                    {s.n}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{s.title}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">{s.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Search Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
            <h2 className="text-xl font-bold text-slate-900">
              Search by Phone or Reference ID
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Enter the exact phone number, email, or booking ID used during reservation.
            </p>

            <form onSubmit={search} className="mt-6">
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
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
                    placeholder="e.g. +91 98123 45678 or Booking ID"
                    className={`w-full rounded-lg border bg-white px-4 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600 ${
                      touched && !q ? "border-red-400 bg-red-50/20" : "border-slate-300"
                    }`}
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-60"
                >
                  <Search className="size-4" />
                  <span>{searching ? "Searching…" : "Search"}</span>
                </button>
              </div>

              {touched && !q && (
                <p className="mt-2 text-xs text-red-600">
                  Please enter a valid phone number, email, or booking ID.
                </p>
              )}
            </form>

            {/* Results Section */}
            <div className="mt-8 border-t border-slate-100 pt-6">
              {!searched && (
                <div className="py-8 text-center text-slate-400">
                  <Ticket className="mx-auto size-8 text-slate-300" />
                  <p className="mt-2 text-xs">
                    Your reservations will appear here once searched.
                  </p>
                </div>
              )}

              {searching && (
                <div className="space-y-3 py-4">
                  <div className="h-16 w-full animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-16 w-full animate-pulse rounded-xl bg-slate-100" />
                </div>
              )}

              {failed && !searching && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center">
                  <AlertCircle className="mx-auto size-6 text-red-500" />
                  <p className="mt-2 text-xs font-semibold text-red-800">
                    Couldn&apos;t connect to lookup service.
                  </p>
                  <p className="mt-1 text-xs text-red-600">
                    Please check your internet connection and try again.
                  </p>
                </div>
              )}

              {searched && !searching && !failed && results?.length === 0 && (
                <div className="py-8 text-center">
                  <p className="text-sm text-slate-600">
                    No bookings found matching <span className="font-semibold text-slate-900">&ldquo;{query}&rdquo;</span>.
                  </p>
                  <button
                    type="button"
                    onClick={clear}
                    className="mt-3 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                  >
                    Clear search and try again
                  </button>
                </div>
              )}

              {results && results.length > 0 && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Found {results.length} booking{results.length > 1 ? "s" : ""}
                  </p>
                  <div className="divide-y divide-slate-100">
                    {results.map((b) => {
                      const [label, badgeClass] = STATUS_TEXT[b.status] || ["Unknown", "text-slate-600 bg-slate-100"];
                      const balance = Math.max(0, b.total - b.amount);
                      return (
                        <div key={b.id} className="py-3.5 first:pt-0 last:pb-0">
                          <Link
                            href={
                              b.status === "approved"
                                ? `/receipt/${b.id}`
                                : `/booking/${b.id}/status`
                            }
                            className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl p-3 transition-colors hover:bg-slate-50 border border-transparent hover:border-slate-200"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <h3 className="text-sm font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
                                  {b.eventName}
                                </h3>
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                                  Table: {b.stallLabel}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-slate-500">
                                {b.eventDate} · Ref: {b.id.toUpperCase()}
                                {b.receiptNo ? ` · ${b.receiptNo}` : ""}
                              </p>
                            </div>
                            <div className="flex items-center gap-3 sm:justify-end">
                              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}>
                                {label}
                              </span>
                              <span className="text-sm font-bold text-slate-900">
                                {rupees(b.amount)}
                              </span>
                            </div>
                          </Link>
                          {b.status === "approved" && balance > 0 && (
                            <Link
                              href={`/booking/${b.id}/status`}
                              className="ml-3 mt-1 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
                            >
                              Pay remaining {rupees(balance)} →
                            </Link>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Support Strip */}
        <div className="mt-16 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="flex size-10 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <HelpCircle className="size-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Need help with your ticket?</h3>
              <p className="text-xs text-slate-500">Contact our support team directly for booking or payment verification queries.</p>
            </div>
          </div>
          <a
            href="mailto:support@eventsbymanya.in"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition-colors"
          >
            <Mail className="size-3.5" />
            <span>support@eventsbymanya.in</span>
          </a>
        </div>
      </div>
    </div>
  );
}
