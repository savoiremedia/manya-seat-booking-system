"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, X } from "lucide-react";
import { Legend, SeatMap } from "@/components/seat-map";
import { mmss, rupees } from "@/lib/format";
import { useSeatRows } from "@/lib/realtime";
import type { EventBundle } from "@/lib/catalog";
import type { Seat, SeatState } from "@/lib/types";

type Errors = Partial<Record<"name" | "email" | "phone", string>>;

function Countdown({
  expiresAt,
  onExpire,
}: {
  expiresAt: number;
  onExpire: () => void;
}) {
  const [, tick] = useState(0);
  const fired = useRef(false);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.round((expiresAt - Date.now()) / 1000));
  useEffect(() => {
    if (left <= 0 && !fired.current) {
      fired.current = true;
      onExpire();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);
  if (left <= 0) return null;
  return (
    <p className="label-mono text-alarm">Seats held — {mmss(left)} left</p>
  );
}

function Field({
  id,
  label,
  value,
  error,
  onChange,
  onBlur,
  type = "text",
  inputMode,
  autoComplete,
}: {
  id: string;
  label: string;
  value: string;
  error?: string;
  onChange: (v: string) => void;
  onBlur: () => void;
  type?: string;
  inputMode?: "text" | "email" | "tel";
  autoComplete?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="label-mono block text-ink2">
        {label}
      </label>
      <input
        id={id}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        value={value}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-err` : undefined}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        className={`mt-1.5 w-full rounded-lg border bg-paper px-3.5 py-2.5 text-base outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp ${
          error ? "border-alarm" : "border-rule2"
        }`}
      />
      {/* error slot always occupies its line — clearing a message must never
          shift the button under the user's pointer */}
      <div className="mt-1.5 min-h-4">
        {error && (
          <p id={`${id}-err`} className="text-xs text-alarm">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

interface Hold {
  reference: string;
  seatCodes: string[];
  expiresAt: number;
}

const MAX_PICK = 5;

export function BookingFlow({ bundle }: { bundle: EventBundle }) {
  const ev = bundle.doc;
  const seats = bundle.seats;
  const router = useRouter();

  const { states } = useSeatRows(bundle.dbId, bundle.rows);

  const [picked, setPicked] = useState<Seat[]>([]);
  const [hold, setHold] = useState<Hold | null>(null);
  const [popupOpen, setPopupOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Locally picked seats read as grey straight away, even before any hold
  // exists — and while our own hold is live they stay grey in the beat
  // before the realtime update lands.
  const liveStates = useMemo(() => {
    const next = { ...states };
    for (const s of picked) next[s.id] = "pending" as SeatState;
    if (hold && Date.now() < hold.expiresAt) {
      for (const code of hold.seatCodes) next[code] = "pending" as SeatState;
    }
    return next;
  }, [states, picked, hold]);

  const counts = useMemo(() => {
    const c: Record<SeatState, number> = {
      available: 0,
      pending: 0,
      booked: 0,
    };
    seats.forEach((s) => (c[liveStates[s.id] ?? "available"] += 1));
    return c;
  }, [seats, liveStates]);

  const priceRange = useMemo(() => {
    const prices = seats.map((s) => s.price);
    return { min: Math.min(...prices), max: Math.max(...prices) };
  }, [seats]);

  const total = useMemo(
    () => picked.reduce((sum, s) => sum + s.price, 0),
    [picked],
  );
  const pickedLabels = useMemo(
    () => picked.map((s) => s.label).join(", "),
    [picked],
  );

  function onSelect(seat: Seat, state: SeatState) {
    if (busy) return;
    // toggle off a locally picked seat even if realtime flipped it grey
    const already = picked.find((s) => s.id === seat.id);
    if (already) {
      setPicked((cur) => cur.filter((s) => s.id !== seat.id));
      setNotice(null);
      return;
    }
    if (state !== "available") {
      setNotice(
        state === "booked"
          ? `Seat ${seat.label} is already booked.`
          : `Seat ${seat.label} is waiting for payment verification.`,
      );
      return;
    }
    if (picked.length >= MAX_PICK) {
      setNotice(`You can pick up to ${MAX_PICK} seats in one booking.`);
      return;
    }
    setPicked((cur) => [...cur, seat].sort((a, b) => a.id.localeCompare(b.id)));
    setNotice(null);
    setErrors({});
  }

  const holdRef = useRef(hold);
  holdRef.current = hold;
  const busyRef = useRef(false);

  /** Closing the popup with a live hold abandons those seats — free them
   *  immediately instead of leaving a grey orphan for 15 minutes. */
  function closePopup() {
    // ignore close while the hold/PATCH is in flight — closing then would
    // orphan a hold whose reference the client hasn't received yet
    if (busyRef.current) return;
    setPopupOpen(false);
    const ref = holdRef.current?.reference;
    if (!ref) return;
    holdRef.current = null;
    setHold(null);
    setPicked([]);
    setForm({ name: "", email: "", phone: "" });
    setErrors({});
    setNotice(null);
    fetch(`/api/bookings/${ref}`, { method: "DELETE" }).catch(() => {});
  }

  function removePick(id: string) {
    setPicked((cur) => cur.filter((s) => s.id !== id));
  }

  // focus trap + Esc + scroll lock while the confirmation popup is open
  useEffect(() => {
    if (!popupOpen) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>("#f-name")?.focus();
    const lenis = (
      window as unknown as {
        __lenis?: { stop?: () => void; start?: () => void };
      }
    ).__lenis;
    lenis?.stop?.();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        closePopup();
        return;
      }
      if (e.key !== "Tab") return;
      const node = panelRef.current;
      if (!node) return;
      const focusables = [
        ...node.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ].filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      lenis?.start?.();
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [popupOpen]);

  const onExpire = useCallback(() => {
    holdRef.current = null;
    setHold(null);
    setPicked([]);
    setPopupOpen(false);
    setNotice(
      "Your hold expired — those seats are free again. Pick them if you still want them.",
    );
    setForm({ name: "", email: "", phone: "" });
  }, []);

  function validate(): Errors {
    const e: Errors = {};
    if (!form.name.trim()) e.name = "Enter the name for the ticket.";
    if (
      form.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())
    )
      e.email = "Enter a valid email, or leave it blank.";
    if (form.phone.replace(/\D/g, "").length < 10)
      e.phone = "Enter a 10-digit phone number.";
    return e;
  }

  function onBlur(field: keyof Errors) {
    const e = validate();
    setErrors((prev) => ({ ...prev, [field]: e[field] }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const e = validate();
    setErrors(e);
    const first = (["name", "email", "phone"] as const).find((k) => e[k]);
    if (first) {
      document.getElementById(`f-${first}`)?.focus();
      return;
    }
    if (busy) return;
    busyRef.current = true;
    setBusy(true);
    try {
      // hold the seats first (atomic — all or nothing)
      let ref = hold?.reference;
      if (!ref) {
        if (picked.length === 0) {
          setBusy(false);
          return;
        }
        const res = await fetch("/api/bookings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventSlug: ev.id,
            seatCodes: picked.map((s) => s.id),
          }),
        });
        if (res.status === 409) {
          const data = (await res.json().catch(() => null)) as {
            seats?: string[];
          } | null;
          const contested = new Set(data?.seats ?? []);
          setPicked((cur) => cur.filter((s) => !contested.has(s.id)));
          setNotice(
            contested.size > 0
              ? `${[...contested].join(", ")} ${
                  contested.size === 1 ? "was" : "were"
                } just taken — we kept your other ${picked.length - contested.size === 1 ? "seat" : "seats"}. Adjust and try again.`
              : "Those seats were just taken — pick different ones.",
          );
          return;
        }
        if (!res.ok) {
          setNotice("Couldn't hold those seats. Please try again.");
          return;
        }
        const data = (await res.json()) as {
          reference: string;
          expiresAt: number;
        };
        ref = data.reference;
        const newHold = {
          reference: ref,
          seatCodes: picked.map((s) => s.id),
          expiresAt: data.expiresAt,
        };
        // sync the ref immediately — a close before React commits must
        // still see the hold so the seats can be released
        holdRef.current = newHold;
        setHold(newHold);
      }
      const res = await fetch(`/api/bookings/${ref}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.status === 409) {
        onExpire();
        return;
      }
      if (!res.ok) {
        setNotice("Couldn't save your details. Try again.");
        return;
      }
      setPopupOpen(false);
      router.push(`/booking/${ref}`);
    } catch {
      setNotice("Network error — your details weren't saved. Try again.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="relative">
      {/* ——— top wash: rose tone melting layer-by-layer into paper, bookending
           the bottom blend into the footer (same as /lookup) ——— */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[26rem]"
        style={{
          background:
            "linear-gradient(180deg, #d9b094 0%, #e0c2a6 30%, #e9dcc6 60%, rgba(235,229,213,0) 100%)",
        }}
      />

      <div className="relative mx-auto w-full max-w-7xl px-5 pt-8 pb-32 sm:px-8 sm:pb-24">
        <Link
          href="/"
          className="label-mono inline-flex items-center gap-1.5 rounded-full border bg-surface/70 px-3.5 py-1.5 text-ink2 transition-colors duration-fast hover:border-ink hover:text-ink"
        >
          <ChevronLeft /> All events
        </Link>

        {/* ——— event header card ——— */}
        <div className="mt-5 rounded-3xl   px-5 py-6 shadow-lift sm:mt-6 sm:px-8 sm:py-7">
          <h1 className="mt-3 font-heading text-4xl leading-[1.02] break-words sm:text-5xl">
            {ev.name}
          </h1>
          <div className="mt-4 flex flex-wrap gap-2">
            {[ev.date, ev.time, `${ev.venue}, ${ev.city}`].map((t) => (
              <span
                key={t}
                className="label-mono rounded-full border border-rule px-3 py-1.5 text-ink2"
              >
                {t}
              </span>
            ))}
          </div>
        </div>

        {/* ——— map + booking summary ——— */}
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
          {/* map card */}
          <div className="min-w-0 rounded-3xl border border-rule2 bg-surface shadow-lift">
            <div className="flex items-center justify-between gap-3 border-b border-rule px-5 py-4 sm:px-6">
              <div>
                <p className="font-heading text-lg leading-none">Standard</p>
                <p className="label-mono mt-1.5 tabular text-ink3">
                  ₹{priceRange.min.toLocaleString("en-IN")}–₹
                  {priceRange.max.toLocaleString("en-IN")} per seat
                </p>
              </div>
            </div>

            <div className="px-4 py-6 sm:px-6">
              <div className="rounded-2xl bg-tint px-3 py-5 sm:px-5">
                <SeatMap
                  rows={ev.rows}
                  cols={ev.cols}
                  seats={seats}
                  states={liveStates}
                  selectedIds={picked.map((s) => s.id)}
                  onSelect={onSelect}
                />
              </div>
            </div>

            {notice && !popupOpen && (
              <p className="mx-4 mb-4 rounded-lg border-l-4 border-alarm bg-stamptint/60 px-4 py-3 text-sm text-alarm sm:mx-6">
                {notice}
              </p>
            )}

            {/* picked-seat chip rail (mobile only — desktop uses the aside) */}
            {picked.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto border-t border-rule px-4 py-3 lg:hidden sm:px-6">
                {picked.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => removePick(s.id)}
                    aria-label={`Remove seat ${s.label}`}
                    className="label-mono flex shrink-0 items-center gap-1.5 rounded-full border border-rise bg-rise px-3 py-1.5 text-ink transition-colors duration-fast hover:border-stamp"
                  >
                    {s.label}
                    <X size={12} strokeWidth={2.5} aria-hidden />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setPicked([])}
                  className="label-mono shrink-0 rounded-full border border-rule px-3 py-1.5 text-ink3 underline underline-offset-2 transition-colors duration-fast hover:text-ink"
                >
                  Clear all
                </button>
              </div>
            )}
          </div>

          {/* desktop booking-summary aside */}
          <aside className="hidden lg:sticky lg:top-6 lg:block lg:self-start">
            <div className="overflow-hidden rounded-3xl border border-ink bg-surface shadow-lift">
              <p className="label-mono flex items-center justify-between gap-3 bg-ink px-5 py-3 text-paper">
                <span>Booking summary</span>
                <span className="tabular text-paper/75">
                  {picked.length}/5 seats
                </span>
              </p>

              <div className="border-b border-rule px-5 py-4">
                <p className="font-heading text-lg leading-snug">{ev.name}</p>
                <p className="label-mono mt-1.5 text-ink2">
                  {ev.date} · {ev.time}
                </p>
                <p className="mt-0.5 text-sm text-ink2">
                  {ev.venue}, {ev.city}
                </p>
              </div>

              <div className="border-b border-rule px-5 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="label-mono text-ink3">Selected seats</p>
                  {picked.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPicked([])}
                      className="label-mono text-stamp underline underline-offset-2 transition-colors duration-fast hover:text-ink"
                    >
                      Clear all
                    </button>
                  )}
                </div>
                {picked.length === 0 ? (
                  <p className="mt-2 text-sm text-ink2">
                    No seats picked yet — select red seats on the map. Up to
                    five per booking.
                  </p>
                ) : (
                  <ul className="mt-2.5 grid  gap-2">
                    {picked.map((s) => (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() => removePick(s.id)}
                          aria-label={`Remove seat ${s.label}`}
                          className="label-mono flex w-full  justify-between items-center gap-1.5 border-b border-rise py-2  text-ink transition-colors duration-fast hover:border-stamp"
                        >
                          <span>{s.label}</span>
                          <span className="inline-flex items-center gap-2 tabular">
                            {rupees(s.price)}
                            <X size={12} strokeWidth={2.5} aria-hidden />
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="px-5 py-4">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-ink2">Tickets ({picked.length})</span>
                  <span className="tabular">{rupees(total)}</span>
                </div>

                <div className="mt-3 flex items-baseline justify-between border-t border-dashed border-rule2 pt-3">
                  <span className="label-mono text-ink3">Amount payable</span>
                  <span className="tabular text-2xl font-semibold">
                    {rupees(total)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={picked.length === 0}
                  onClick={() => setPopupOpen(true)}
                  className="label-mono cursor-pointer mt-4 w-full rounded-full bg-ink px-4 py-3 text-paper transition-colors duration-fast ease-ledger hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {picked.length === 0
                    ? "Pick seats to continue"
                    : `Proceed to pay · ${rupees(total)} →`}
                </button>
                <p className="mt-2 text-center text-xs text-ink3">
                  Secure checkout · Seats held for 15 minutes once you proceed
                </p>
              </div>
            </div>
          </aside>
        </div>
        <div className="mt-6 shrink-0">
          <Legend
            counts={{ ...counts, selected: picked.length }}
            withSelected
          />
        </div>
      </div>

      {/* ——— mobile sticky pay bar: floating rounded card, never flush
           against the viewport so it can't sit on top of content ——— */}
      {picked.length > 0 && (
        <div className="fixed inset-x-3 bottom-3 z-40 rounded-2xl border border-ink bg-paper/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-lift backdrop-blur-sm lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="label-mono text-ink">
                {picked.length} {picked.length === 1 ? "seat" : "seats"}{" "}
                selected
              </p>
              <p className="label-mono mt-0.5 truncate tabular text-ink3">
                {pickedLabels} · {rupees(total)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPopupOpen(true)}
              className="label-mono shrink-0 rounded-full bg-ink px-5 py-2.5 text-paper transition-colors duration-fast ease-ledger hover:bg-stamp active:translate-y-px"
            >
              Pay {rupees(total)} →
            </button>
          </div>
        </div>
      )}

      {/* ——— confirm-details popup ——— */}
      <AnimatePresence>
        {popupOpen && (
          <div className="fixed inset-0  z-50 flex items-end sm:items-center sm:justify-center">
            <motion.button
              type="button"
              aria-label="Close"
              tabIndex={-1}
              onClick={closePopup}
              className="absolute inset-0 cursor-default bg-ink/55 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={reduceMotion ? { duration: 0 } : { duration: 0.22 }}
            />
            <motion.div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-title"
              data-lenis-prevent
              className="relative z-10 max-h-[92dvh] max-h-[92vh] w-full max-w-md overflow-y-scroll rounded-3xl border border-ink bg-paper shadow-lift"
              initial={reduceMotion ? false : { y: 56, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { y: 40, opacity: 0 }}
              transition={
                reduceMotion
                  ? { duration: 0.12 }
                  : { duration: 0.34, ease: [0.16, 1, 0.3, 1] }
              }
            >
              <div className="flex items-start justify-between gap-4 border-b border-ink bg-ink px-5 py-4 text-paper">
                <div className="min-w-0">
                  <h2
                    id="confirm-title"
                    className="font-heading text-2xl leading-none text-paper"
                  >
                    Confirm your seats
                  </h2>
                  <p className="label-mono mt-1.5 truncate tabular text-paper/75">
                    {pickedLabels} · {rupees(total)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closePopup}
                  aria-label="Close"
                  className="-mr-1.5 -mt-1 shrink-0 rounded-full p-1.5 text-paper/75 transition-colors duration-fast hover:text-paper focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
                >
                  <X size={20} aria-hidden />
                </button>
              </div>

              <form onSubmit={submit} noValidate className="px-5 py-4">
                {picked.length > 0 && (
                  <div className="mb-4">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="label-mono text-ink3">Selected seats</p>
                      <button
                        type="button"
                        onClick={() => setPicked([])}
                        className="label-mono text-stamp underline underline-offset-2 transition-colors duration-fast hover:text-ink"
                      >
                        Clear all
                      </button>
                    </div>
                    <ul className="mt-1">
                      {picked.map((s) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => removePick(s.id)}
                            aria-label={`Remove seat ${s.label}`}
                            className="label-mono flex w-full items-center justify-between gap-1.5 border-b border-rise py-1.5 text-ink transition-colors duration-fast hover:border-stamp"
                          >
                            <span>{s.label}</span>
                            <span className="inline-flex items-center gap-2 tabular">
                              {rupees(s.price)}
                              <X size={12} strokeWidth={2.5} aria-hidden />
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="rounded-2xl border border-rule bg-surface px-4 py-3">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-ink2">Tickets ({picked.length})</span>
                    <span className="tabular">{rupees(total)}</span>
                  </div>

                  <div className="mt-2.5 flex items-baseline justify-between border-t border-dashed border-rule2 pt-2.5">
                    <span className="label-mono text-ink3">Total payable</span>
                    <span className="tabular text-xl font-semibold">
                      {rupees(total)}
                    </span>
                  </div>
                  {hold && (
                    <div className="mt-2.5 border-t border-rule pt-2.5">
                      <Countdown
                        expiresAt={hold.expiresAt}
                        onExpire={onExpire}
                      />
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-col gap-4">
                  <Field
                    id="f-name"
                    label="Name"
                    value={form.name}
                    error={errors.name}
                    autoComplete="name"
                    onChange={(v) => setForm((f) => ({ ...f, name: v }))}
                    onBlur={() => onBlur("name")}
                  />
                  <Field
                    id="f-email"
                    label="Email (optional)"
                    type="email"
                    inputMode="email"
                    value={form.email}
                    error={errors.email}
                    autoComplete="email"
                    onChange={(v) => setForm((f) => ({ ...f, email: v }))}
                    onBlur={() => onBlur("email")}
                  />
                  <Field
                    id="f-phone"
                    label="Phone"
                    type="tel"
                    inputMode="tel"
                    value={form.phone}
                    error={errors.phone}
                    autoComplete="tel"
                    onChange={(v) => setForm((f) => ({ ...f, phone: v }))}
                    onBlur={() => onBlur("phone")}
                  />
                </div>

                {notice && (
                  <p
                    role="alert"
                    className="mt-3 rounded-lg border-l-4 border-alarm bg-stamptint/60 px-3 py-2 text-sm text-alarm"
                  >
                    {notice}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy || picked.length === 0}
                  aria-busy={busy}
                  className="label-mono cursor-pointer mt-4 w-full rounded-full bg-ink px-4 py-3.5 text-paper transition-colors duration-fast ease-ledger hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy
                    ? "Working…"
                    : hold
                      ? `Retry — confirm & pay ${rupees(total)} →`
                      : `Confirm & pay ${rupees(total)} →`}
                </button>
                <p className="mt-2 text-center text-xs text-ink3">
                  Seats are held for 15 minutes once you confirm.
                </p>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ——— layer-by-layer blend into the footer: last stop is the footer
           gradient's exact first color (#d9b094) — pixel-flush seam ——— */}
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
