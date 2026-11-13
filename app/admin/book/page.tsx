"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AdminChrome } from "@/components/admin-chrome";
import { SeatMap, Legend } from "@/components/seat-map";
import { browser } from "@/lib/supabase/client";
import { toEventDoc, toSeat, type EventRow, type SeatRow } from "@/lib/db";
import { useSeatRows } from "@/lib/realtime";
import { rupees } from "@/lib/format";
import type { Seat, SeatState } from "@/lib/types";

export default function AdminBookPage() {
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [eventSlug, setEventSlug] = useState<string>("");
  const [seats, setSeats] = useState<SeatRow[]>([]);
  const [seatsLoading, setSeatsLoading] = useState(false);
  const [selected, setSelected] = useState<Seat[]>([]);
  const [form, setForm] = useState({ name: "", phone: "", email: "" });
  const [errors, setErrors] = useState<{ name?: string; phone?: string; email?: string }>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [done, setDone] = useState<{ reference: string; receiptNo: string | null } | null>(null);

  const ev = events?.find((e) => e.slug === eventSlug) ?? null;

  useEffect(() => {
    let stop = false;
    browser()
      .from("event")
      .select("*")
      .order("date")
      .then(({ data, error }: { data: unknown; error: { message: string } | null }) => {
        if (stop) return;
        if (error) {
          setLoadFailed(true);
          return;
        }
        setEvents((data as unknown as EventRow[]) ?? []);
      })
      .catch(() => {
        if (!stop) setLoadFailed(true);
      });
    return () => {
      stop = true;
    };
  }, []);

  // load seats whenever the event changes
  useEffect(() => {
    setSelected([]);
    setDone(null);
    setNotice(null);
    setSeats([]);
    if (!ev) return;
    let stop = false;
    setSeatsLoading(true);
    browser()
      .from("seats")
      .select("id, event_id, code, row, label, price, status, hold_expires_at")
      .eq("event_id", ev.id)
      .order("code")
      .then(({ data, error }: { data: unknown; error: { message: string } | null }) => {
        if (stop) return;
        if (!error) setSeats((data as unknown as SeatRow[]) ?? []);
        setSeatsLoading(false);
      })
      .catch(() => {
        if (!stop) setSeatsLoading(false);
      });
    return () => {
      stop = true;
    };
  }, [ev]);

  const { states } = useSeatRows(ev?.id ?? "", seats);
  const view = ev && seats.length > 0 ? toEventDoc(ev, seats) : null;
  const mappedSeats = seats.map(toSeat);
  const counts: Record<SeatState, number> = { available: 0, pending: 0, booked: 0 };
  for (const s of seats) {
    const st = states[s.code] ?? "available";
    counts[st] += 1;
  }

  function pick(seat: Seat, state: SeatState) {
    if (state !== "available") return; // only white seats can be booked
    const already = selected.some((s) => s.id === seat.id);
    if (!already && selected.length >= 5) {
      setNotice("You can book up to 5 seats in one go.");
      return;
    }
    // toggle in/out of the pick list — 1..5 seats per counter sale
    setSelected((cur) =>
      already
        ? cur.filter((s) => s.id !== seat.id)
        : [...cur, seat].sort((a, b) => a.id.localeCompare(b.id)),
    );
    setNotice(null);
    setDone(null);
  }

  function validate() {
    const e: typeof errors = {};
    if (!form.name.trim()) e.name = "Enter the attendee's name.";
    if (form.phone.replace(/\D/g, "").length < 10)
      e.phone = "Enter a 10-digit phone number.";
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      e.email = "Enter a valid email, or leave it blank.";
    setErrors(e);
    return e;
  }

  async function book(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      const first = (["name", "phone", "email"] as const).find((k) => errs[k]);
      if (first) document.getElementById(`a-${first}`)?.focus();
      return;
    }
    if (!ev || selected.length === 0 || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventSlug: ev.slug,
          seatCodes: selected.map((s) => s.id),
          name: form.name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || undefined,
        }),
      });
      if (res.status === 409) {
        const data = (await res.json().catch(() => null)) as {
          seats?: string[];
        } | null;
        const contested = new Set(data?.seats ?? []);
        setNotice(
          contested.size > 0
            ? `${[...contested].join(", ")} ${
                contested.size === 1 ? "was" : "were"
              } just taken — that ${contested.size === 1 ? "seat" : "those seats"} came off your pick. Book the rest?`
            : "Those seats were just taken — pick different white seats.",
        );
        setSelected((cur) => cur.filter((s) => !contested.has(s.id)));
        return;
      }
      if (!res.ok) {
        setNotice("Couldn't book those seats. Try again.");
        return;
      }
      const data = (await res.json()) as {
        reference: string;
        receiptNo: string | null;
      };
      setDone({ reference: data.reference, receiptNo: data.receiptNo });
      setSelected([]);
      setForm({ name: "", phone: "", email: "" });
      setErrors({});
    } catch {
      setNotice("Network error — the seats weren't booked. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminChrome>
      <div className="mt-8 border-b border-rule pb-4">
        <h1 className="text-2xl font-medium">Book seats</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink2">
          Counter sale — pick white seats, take the payment at the desk, and
          issue the receipt on the spot. Up to five seats per sale. Phone
          number is required; email is optional. The receipt link can be
          printed or shared right away.
        </p>
      </div>

      {loadFailed && (
        <div className="mt-10 border border-alarm px-6 py-10 text-center">
          <p role="alert" className="text-alarm">
            Couldn&apos;t load the events — check your connection.
          </p>
        </div>
      )}

      {!loadFailed && events === null && (
        <div className="mt-6 h-16 w-full animate-pulse bg-tint" role="status" aria-label="Loading events" />
      )}

      {events !== null && !loadFailed && (
        <>
          {/* 1 · Pick the event */}
          <fieldset className="mt-8">
            <legend className="label-mono text-ink3">1 · Event</legend>
            <div className="mt-3 flex flex-wrap gap-3">
              {events.map((e) => {
                const active = e.slug === eventSlug;
                return (
                  <button
                    key={e.slug}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setEventSlug(e.slug)}
                    className={`border px-4 py-3 text-left transition-all duration-fast focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper ${
                      active
                        ? "border-ink bg-ink text-paper"
                        : "border-rule2 hover:border-ink"
                    }`}
                  >
                    <span className="block font-medium">{e.name}</span>
                    <span
                      className={`label-mono mt-1 block ${active ? "text-paper/80" : "text-ink3"}`}
                    >
                      {e.date} · {e.city}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 2 · Pick the seat */}
          {ev && (
            <fieldset className="mt-10">
              <legend className="label-mono text-ink3">2 · Seats — white ones only, up to five</legend>
              <div className="mt-3">
                <Legend counts={counts} />
              </div>
              {seatsLoading && seats.length === 0 ? (
                <div className="mt-4 h-64 w-full animate-pulse bg-tint" role="status" aria-label="Loading seats" />
              ) : view ? (
                <div className="mt-5">
                  <SeatMap
                    rows={view.rows}
                    cols={view.cols}
                    seats={mappedSeats}
                    states={states}
                    selectedIds={selected.map((s) => s.id)}
                    onSelect={pick}
                  />
                </div>
              ) : null}
            </fieldset>
          )}

          {/* 3 · Details + confirm */}
          {selected.length > 0 && (
            <form onSubmit={book} className="mt-10 border border-rule2 bg-surface p-5">
              <p className="label-mono text-ink3">3 · Details for {ev?.name}</p>
              <p className="mt-2 text-lg font-medium">
                Seat{selected.length === 1 ? "" : "s"}{" "}
                {selected.map((s) => s.label).join(", ")} ·{" "}
                <span className="tabular">
                  {rupees(selected.reduce((sum, s) => sum + s.price, 0))}
                </span>
              </p>

              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="a-name" className="label-mono block text-ink2">
                    Name
                  </label>
                  <input
                    id="a-name"
                    type="text"
                    autoComplete="name"
                    value={form.name}
                    aria-invalid={!!errors.name}
                    aria-describedby={errors.name ? "a-name-err" : undefined}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    className={`mt-1.5 w-full border bg-paper px-3 py-2.5 outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp ${
                      errors.name ? "border-alarm" : "border-rule2"
                    }`}
                  />
                  <div className="mt-1 min-h-4">
                    {errors.name && (
                      <p id="a-name-err" className="text-xs text-alarm">{errors.name}</p>
                    )}
                  </div>
                </div>
                <div>
                  <label htmlFor="a-phone" className="label-mono block text-ink2">
                    Phone
                  </label>
                  <input
                    id="a-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={form.phone}
                    aria-invalid={!!errors.phone}
                    aria-describedby={errors.phone ? "a-phone-err" : undefined}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="+91 98123 45678"
                    className={`mt-1.5 w-full border bg-paper px-3 py-2.5 outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp ${
                      errors.phone ? "border-alarm" : "border-rule2"
                    }`}
                  />
                  <div className="mt-1 min-h-4">
                    {errors.phone && (
                      <p id="a-phone-err" className="text-xs text-alarm">{errors.phone}</p>
                    )}
                  </div>
                </div>
                <div>
                  <label htmlFor="a-email" className="label-mono block text-ink2">
                    Email (optional)
                  </label>
                  <input
                    id="a-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={form.email}
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? "a-email-err" : undefined}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="name@example.com"
                    className={`mt-1.5 w-full border bg-paper px-3 py-2.5 outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp ${
                      errors.email ? "border-alarm" : "border-rule2"
                    }`}
                  />
                  <div className="mt-1 min-h-4">
                    {errors.email && (
                      <p id="a-email-err" className="text-xs text-alarm">{errors.email}</p>
                    )}
                  </div>
                </div>
              </div>

              {notice && (
                <p role="alert" className="mt-3 text-sm text-alarm">
                  {notice}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                aria-busy={busy}
                className="label-mono mt-5 bg-ink px-6 py-3.5 text-paper transition-all duration-fast hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-px disabled:opacity-60"
              >
                {busy
                  ? "Booking…"
                  : `Book & issue receipt · ${rupees(
                      selected.reduce((sum, s) => sum + s.price, 0),
                    )}`}
              </button>
            </form>
          )}

          {notice && selected.length === 0 && (
            <p role="alert" className="mt-6 text-sm text-alarm">
              {notice}
            </p>
          )}

          {/* Success panel */}
          {done && (
            <div
              role="status"
              className="mt-8 border border-book bg-surface p-5"
            >
              <p className="label-mono text-book">Booked &amp; confirmed</p>
              <p className="mt-2 text-lg font-medium">
                Receipt {done.receiptNo} ·{" "}
                <span className="tabular">{done.reference}</span>
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link
                  href={`/receipt/${done.reference}`}
                  className="label-mono bg-ink px-5 py-3 text-paper transition-all duration-fast hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
                >
                  Open &amp; print receipt →
                </Link>
                <button
                  type="button"
                  onClick={() => setDone(null)}
                  className="label-mono border border-rule2 px-5 py-3 transition-colors duration-fast hover:border-ink"
                >
                  Book another seat
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </AdminChrome>
  );
}
