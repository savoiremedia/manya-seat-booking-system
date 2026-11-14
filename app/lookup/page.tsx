"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { rupees, shortTime } from "@/lib/format";
import type { Booking, BookingStatus } from "@/lib/types";

const STATUS_TEXT: Record<BookingStatus, [string, string]> = {
  held: ["Held", "text-wait"],
  pending_review: ["Under review", "text-wait"],
  approved: ["Confirmed", "text-book"],
  rejected: ["Not matched", "text-alarm"],
  expired: ["Expired", "text-alarm"],
};

/** chip fill per status — tint only, never a new hue */
const STATUS_BG: Record<BookingStatus, string> = {
  held: "bg-tint",
  pending_review: "bg-tint",
  approved: "bg-booktint",
  rejected: "bg-stamptint",
  expired: "bg-stamptint",
};

interface Result extends Booking {
  seatLabel: string;
  eventName: string;
  eventDate: string;
}

const EASE = [0.22, 1, 0.36, 1] as const;

/** Help strip lives below the fold, so it is scrubbed to its own scroll
    position — rises in as it enters and reverses when scrolling back up. */
function HelpStrip({ reduce }: { reduce: boolean | null }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 0.9", "start 0.55"],
  });
  const smooth = useSpring(scrollYProgress, { stiffness: 70, damping: 20 });


  const bodyOpacity = useTransform(smooth, [0.40, 0.9], [0, 1]);
  const bodyY = useTransform(smooth, [0.25, 0.9], [12, 0]);

  return (
    <div
      ref={ref}
      className="mt-14 grid gap-6 py-8 md:grid-cols-[1.1fr_1fr] "
    >
      <motion.div
        style={reduce ? undefined : { opacity: bodyOpacity, y: bodyY }}
      >
        <h2 className="font-heading text-xl uppercase tracking-[0.01em] sm:text-2xl">
          A little help before the big night?
        </h2>
      </motion.div>
      <motion.div style={reduce ? undefined : { opacity: bodyOpacity, y: bodyY }}>
        <p className="text-sm text-ink2">
          Use the same phone number  you booked with.
        </p>
        <Link
          href="mailto:hello@eventbooking.in"
          className="label-mono mt-2 inline-flex items-center gap-1.5 text-stamp underline decoration-stamp/60 underline-offset-4 transition-colors duration-fast hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
        >
          Still can&apos;t find it? Contact support
          <span aria-hidden>↗</span>
        </Link>
      </motion.div>
    </div>
  );
}

const STEPS = [
  ["01", "Find your seat"],
  ["02", "Check your booking status"],
  ["03", "Access your receipt"],
];

export default function LookupPage() {
  const reduce = useReducedMotion();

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


  const enter = (delay: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 16 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 0.2 },
          transition: { duration: 0.55, delay, ease: EASE },
        };

  return (
    <div className="relative">
   
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[26rem]"
        style={{
          background:
            "linear-gradient(180deg, #d9b094 0%, #e0c2a6 30%, #e9dcc6 60%, rgba(235,229,213,0) 100%)",
        }}
      />
      <div className="relative mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8">
      <div className="grid gap-12 pt-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div>
       

          <motion.h1
            {...enter(0.08)}
            className="mt-4 font-heading text-[clamp(3rem,6.5vw,5.5rem)] uppercase leading-[0.95] tracking-[-0.01em]"
          >
            Find your
            <br />
            ticket.
          </motion.h1>

        

          <motion.ol
            {...enter(0.24)}
            className="mt-8 max-w-md overflow-hidden rounded-3xl "
          >
            {STEPS.map(([n, label], i) => (
              <li
                key={n}
                className={`flex items-baseline gap-5 px-5 py-7 ${
                  i < STEPS.length - 1 ? "border-b border-rule" : ""
                }`}
              >
                <span className="label-mono text-stamp">{n}</span>
                <span className="text-sm">{label}</span>
              </li>
            ))}
          </motion.ol>
        </div>

        {/* right column — search card */}
        <motion.section
          {...enter(0.12)}
          className="relative overflow-hidden rounded-3xl border border-rule2 bg-surface shadow-lift"
        >
          {/* accent top rule wipes in from the left — animate on mount:
               whileInView never fires here (scaleX(0) = zero-area target) */}
          <motion.span
            aria-hidden
            className="absolute inset-x-0 top-0 h-1 origin-left bg-stamp"
            {...(reduce
              ? {}
              : {
                  initial: { scaleX: 0 },
                  animate: { scaleX: 1 },
                  transition: { duration: 0.7, delay: 0.4, ease: EASE },
                })}
          />

          <div className="px-6 py-8 sm:px-8">
          
            <h2 className="mt-3 text-2xl font-semibold text-ink sm:text-3xl">
              Let&apos;s get you to your booking.
            </h2>
            <p className="mt-2 text-sm text-ink2">
              Your seat, status, and receipt — right here.
            </p>

            <form onSubmit={search} className="mt-7">
             
              <div className="mt-2 flex flex-col gap-3 sm:flex-row">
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
                  className={`w-full flex-1 rounded-lg border bg-paper px-3.5 py-2.5 text-base outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp ${
                    touched && !q ? "border-alarm" : "border-rule2"
                  }`}
                />
                <button
                  type="submit"
                  disabled={searching}
                  aria-busy={searching}
                  className="label-mono cursor-pointer inline-flex shrink-0 items-center justify-center gap-2.5 rounded-full bg-ink px-5 py-2.5 text-paper transition-all duration-fast ease-ledger hover:bg-stamp focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:translate-y-px disabled:opacity-60"
                >
                  {searching ? "Finding..." : "Find your ticket"}
                </button>
              </div>
              {/* reserved so showing the message can't move the Search button */}
              <div className="mt-1.5 min-h-4">
                {touched && !q && (
                  <p className="text-xs text-alarm">
                    Type a phone number, email, or a booking reference first.
                  </p>
                )}
              </div>
              <p className="mt-1 text-xs text-ink3">
                Use the details you entered when booking.
              </p>
            </form>
          </div>

          {/* ——— results / empty / error states ——— */}
          <div className="border-t border-rule px-6 pt-8 pb-8 sm:px-8">
            {!searched && (
              <div className="text-center" role="status">
               
                <p className="mt-4 text-base font-semibold text-ink">
                  Your next great memory is waiting.
                </p>
                <p className="mx-auto mt-2 max-w-xs text-sm text-ink2">
                  Nothing searched yet. Your bookings will list here with
                  their seat, status, and receipt.
                </p>
              </div>
            )}

            {searching && (
              <div role="status">
                <div className="h-16 w-full animate-pulse rounded-2xl bg-tint" />
                <span className="sr-only">Searching your bookings…</span>
              </div>
            )}

            {failed && !searching && (
              <div>
                <p role="alert" className="text-alarm">
                  We couldn&apos;t run that search — check your connection
                  and try again.
                </p>
                <button
                  type="button"
                  onClick={() => setFailed(false)}
                  className="label-mono mt-4 rounded-full border border-rule2 px-4 py-2 text-ink2 transition-colors duration-fast hover:border-ink hover:text-ink"
                >
                  Dismiss
                </button>
              </div>
            )}

            {searched && !searching && !failed && results?.length === 0 && (
              <div>
                <p className="text-ink2">
                  No bookings match <span className="text-ink">“{query}”</span>.
                </p>
                <button
                  type="button"
                  onClick={clear}
                  className="label-mono mt-4 rounded-full border border-rule2 px-4 py-2 text-ink2 transition-colors duration-fast hover:border-ink hover:text-ink"
                >
                  Clear search
                </button>
              </div>
            )}

            {results && results.length > 0 && (
              <ul>
                {results.map((b, i) => {
                  const [label, tone] = STATUS_TEXT[b.status];
                  return (
                    <motion.li
                      key={b.id}
                      initial={reduce ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4, delay: i * 0.08, ease: EASE }}
                    >
                      <Link
                        href={
                          b.status === "approved"
                            ? `/receipt/${b.id}`
                            : `/booking/${b.id}/status`
                        }
                        className="group grid gap-3 rounded-2xl border-b border-rule px-2 py-4 -mx-2 transition-colors duration-fast hover:bg-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-surface sm:grid-cols-[1fr_auto] sm:items-center"
                      >
                        <div>
                          <div className="flex flex-wrap items-baseline gap-x-3">
                            <h3 className="text-lg font-medium group-hover:text-stamp">
                              {b.eventName}
                            </h3>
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
                          <span
                            className={`label-mono rounded-full border border-rule2 px-2.5 py-1 ${tone} ${STATUS_BG[b.status]}`}
                          >
                            {label}
                          </span>
                          <span className="tabular font-medium">
                            {rupees(b.amount)}
                          </span>
                        </div>
                      </Link>
                    </motion.li>
                  );
                })}
              </ul>
            )}
          </div>
        </motion.section>
      </div>

      <HelpStrip reduce={reduce} />
    </div>

   
      <div
        aria-hidden
        className="h-32 w-full sm:h-40"
        style={{
          background:
            "linear-gradient(180deg, #ebe5d5 0%, #e9dcc6 28%, #e2cbaa 55%, #dcbda0 78%, #d9b094 100%)",
        }}
      />
    </div>
   
  );
}
