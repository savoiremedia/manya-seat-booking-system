"use client";

import { useEffect, useState } from "react";
import { AdminChrome } from "@/components/admin-chrome";
import { browser } from "@/lib/supabase/client";
import { toEventDoc, toSeat, type EventRow, type SeatRow } from "@/lib/db";
import { useSeatRows } from "@/lib/realtime";
import type { Seat, SeatState } from "@/lib/types";
import { SaleToolbar } from "../_components/sale-toolbar";
import { SeatPicker } from "../_components/seat-picker";
import { BookingForm, type BookForm, type BookErrors } from "../_components/booking-form";
import { BookedPanel, type Booked } from "../_components/booked-panel";
import { Detail } from "../_components/queue-detail";

export default function AdminBookPage() {
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [eventSlug, setEventSlug] = useState<string>("");
  const [seats, setSeats] = useState<SeatRow[]>([]);
  const [seatsLoading, setSeatsLoading] = useState(false);
  const [selected, setSelected] = useState<Seat[]>([]);
  const [form, setForm] = useState<BookForm>({ name: "", phone: "", email: "" });
  const [errors, setErrors] = useState<BookErrors>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [done, setDone] = useState<Booked | null>(null);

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
        const rows = (data as unknown as EventRow[]) ?? [];
        setEvents(rows);
        // default to the next event so the chart isn't empty on arrival
        setEventSlug((cur) => cur || rows[0]?.slug || "");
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
    if (state !== "available") return; // only red seats can be booked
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
    const e: BookErrors = {};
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
            : "Those seats were just taken — pick different red seats.",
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
    <AdminChrome
      title="Book seats"
      subtitle="Counter sale — take the payment at the desk and issue the receipt on the spot."
    >
      {loadFailed && (
        <div className="mt-6 rounded-3xl border border-alarm px-6 py-10 text-center">
          <p role="alert" className="text-alarm">
            Couldn&apos;t load the events — check your connection.
          </p>
        </div>
      )}

      {!loadFailed && events === null && (
        <div className="mt-6 h-16 w-full animate-pulse rounded-2xl bg-tint" role="status" aria-label="Loading events" />
      )}

      {events !== null && !loadFailed && (
        <>
          {/* event dropdown + live seat status, one line */}
          <SaleToolbar
            events={events}
            eventSlug={eventSlug}
            onPick={setEventSlug}
            counts={counts}
            selectedCount={selected.length}
          />

          {ev && (
            <SeatPicker
              loading={seatsLoading}
              doc={view}
              seats={mappedSeats}
              states={states}
              selectedIds={selected.map((s) => s.id)}
              onSelect={pick}
            />
          )}

          {/* 3 · Details + confirm */}
          {ev && selected.length > 0 && (
            <BookingForm
              ev={ev}
              selected={selected}
              form={form}
              errors={errors}
              busy={busy}
              notice={notice}
              onField={(field, value) =>
                setForm((f) => ({ ...f, [field]: value }))
              }
              onSubmit={book}
            />
          )}

          {notice && selected.length === 0 && (
            <p role="alert" className="mt-6 text-sm text-alarm">
              {notice}
            </p>
          )}

          {/* Success panel */}
          {done && <BookedPanel done={done} onReset={() => setDone(null)} />}

        </>
      )}
    </AdminChrome>
  );
}
