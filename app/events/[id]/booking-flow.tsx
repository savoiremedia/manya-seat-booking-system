"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Legend, SeatMap } from "@/components/seat-map";
import { mmss } from "@/lib/format";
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
  return <p className="label-mono text-alarm">Seat held — {mmss(left)} left</p>;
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
        className={`mt-1.5 w-full border bg-paper px-3 py-2.5 text-base outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp ${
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
  seatCode: string;
  expiresAt: number;
}

export function BookingFlow({ bundle }: { bundle: EventBundle }) {
  const ev = bundle.doc;
  const seats = bundle.seats;
  const router = useRouter();

  const { states } = useSeatRows(bundle.dbId, bundle.rows);

  const [selected, setSelected] = useState<Seat | null>(null);
  const [hold, setHold] = useState<Hold | null>(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // While our own hold is live the seat is grey, even in the beat before
  // the realtime update lands.
  const liveStates = useMemo(() => {
    if (!hold || Date.now() >= hold.expiresAt) return states;
    return { ...states, [hold.seatCode]: "pending" as SeatState };
  }, [states, hold]);

  const counts = useMemo(() => {
    const c: Record<SeatState, number> = { available: 0, pending: 0, booked: 0 };
    seats.forEach((s) => (c[liveStates[s.id] ?? "available"] += 1));
    return c;
  }, [seats, liveStates]);

  async function onSelect(seat: Seat, state: SeatState) {
    if (state !== "available") {
      setNotice(
        state === "booked"
          ? `Seat ${seat.label} is already booked.`
          : `Seat ${seat.label} is waiting for payment verification.`,
      );
      return;
    }
    if (busy) return;
    setBusy(true);
    setNotice(null);
    setErrors({});
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventSlug: ev.id, seatCode: seat.id }),
      });
      if (res.status === 409) {
        setNotice(`Seat ${seat.label} was just taken — pick another one.`);
        return;
      }
      if (!res.ok) {
        setNotice("Couldn't hold that seat. Please try again.");
        return;
      }
      const data = (await res.json()) as {
        reference: string;
        expiresAt: number;
      };
      setSelected(seat);
      setHold({
        reference: data.reference,
        seatCode: seat.id,
        expiresAt: data.expiresAt,
      });
    } catch {
      setNotice("Network error — couldn't hold that seat. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const onExpire = useCallback(() => {
    setHold(null);
    setSelected(null);
    setNotice("Your hold expired — the seat is free again. Pick it if you still want it.");
    setForm({ name: "", email: "", phone: "" });
  }, []);

  async function release() {
    const ref = hold?.reference;
    setHold(null);
    setSelected(null);
    setNotice(null);
    setErrors({});
    if (ref) {
      try {
        await fetch(`/api/bookings/${ref}`, { method: "DELETE" });
      } catch {
        /* the DB sweep reclaims it anyway */
      }
    }
  }

  function validate(): Errors {
    const e: Errors = {};
    if (!form.name.trim()) e.name = "Enter the name for the ticket.";
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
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
    if (!hold || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/bookings/${hold.reference}`, {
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
      router.push(`/booking/${hold.reference}`);
    } catch {
      setNotice("Network error — your details weren't saved. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-5 pt-10 pb-20 sm:px-8">
      <Link href="/" className="label-mono text-ink3 hover:text-ink">
        ← All events
      </Link>

      <div className="mt-6 grid gap-10 lg:grid-cols-[1fr_20rem] lg:gap-14">
        <div className="min-w-0">
          <div className="border-b border-ink pb-6">
            <p className="label-mono text-stamp">{ev.code} · Now booking</p>
            <h1 className="mt-3 text-3xl font-medium sm:text-4xl">{ev.name}</h1>
            <p className="mt-3 text-ink2">{ev.tagline}</p>
            <p className="label-mono mt-4 text-ink2">
              {ev.date} · {ev.time} · {ev.venue}, {ev.city}
            </p>
          </div>

          <div className="mt-8">
            <SeatMap
              rows={ev.rows}
              cols={ev.cols}
              seats={seats}
              states={liveStates}
              selectedId={selected?.id ?? null}
              onSelect={onSelect}
            />
          </div>

          <div className="mt-6 border-t border-rule pt-6">
            <Legend counts={counts} />
            {notice && (
              <p className="mt-4 border-l-2 border-alarm pl-3 text-sm text-alarm">
                {notice}
              </p>
            )}
          </div>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="border border-ink bg-surface">
            <div className="flex items-baseline justify-between border-b border-rule px-5 py-3">
              <span className="label-mono text-ink3">Booking slip</span>
              <span className="label-mono text-ink3">{ev.code}</span>
            </div>

            {!selected ? (
              <div className="px-5 py-8">
                <p className="text-sm text-ink2">
                  {busy
                    ? "Holding your seat…"
                    : "No seat selected. Pick any white seat on the map — it turns grey the moment you click it."}
                </p>
              </div>
            ) : (
              <form onSubmit={submit} noValidate className="px-5 py-5">
                <div className="flex items-end justify-between border-b border-rule pb-4">
                  <div>
                    <p className="label-mono text-ink3">Seat</p>
                    <p className="font-heading text-3xl leading-none">
                      {selected.label}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="label-mono text-ink3">Price</p>
                    <p className="tabular text-xl font-medium">
                      ₹{selected.price.toLocaleString("en-IN")}
                    </p>
                  </div>
                </div>

                {hold && (
                  <div className="border-b border-rule py-3">
                    <Countdown expiresAt={hold.expiresAt} onExpire={onExpire} />
                  </div>
                )}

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

                <button
                  type="submit"
                  disabled={busy || !hold}
                  aria-busy={busy}
                  className="label-mono mt-5 w-full bg-ink px-4 py-3 text-paper transition-all duration-fast ease-ledger hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy ? "Working…" : "Continue to payment →"}
                </button>
                <button
                  type="button"
                  onClick={release}
                  className="label-mono mt-2 w-full px-4 py-3 text-ink3 transition-colors duration-fast hover:text-ink focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
                >
                  Release seat
                </button>
                <p className="mt-3 text-xs text-ink3">
                  Your seat stays grey until our team verifies your payment.
                </p>
              </form>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
