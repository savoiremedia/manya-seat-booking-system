"use client";

import { useEffect, useMemo, useState } from "react";
import { AdminChrome } from "@/components/admin-chrome";
import { browser } from "@/lib/supabase/client";
import { stallTableOf, toEventDoc, toStall, type EventRow, type StallRow } from "@/lib/db";
import { useStallRows } from "@/lib/realtime";
import type { Stall, StallState } from "@/lib/types";
import { SaleToolbar } from "../_components/sale-toolbar";
import { StallPicker } from "../_components/seat-picker";
import { BookingForm, type BookForm, type BookErrors } from "../_components/booking-form";
import { BookedPanel, type Booked } from "../_components/booked-panel";
import { Detail } from "../_components/queue-detail";

export default function AdminBookPage() {
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [eventSlug, setEventSlug] = useState<string>("");
  const [stalls, setStalls] = useState<StallRow[]>([]);
  const [stallsLoading, setStallsLoading] = useState(false);
  const [selected, setSelected] = useState<Stall[]>([]);
  const [form, setForm] = useState<BookForm>({
    name: "",
    phone: "",
    email: "",
    firmName: "",
    product: "",
  });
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

  // load stalls whenever the event changes
  useEffect(() => {
    setSelected([]);
    setDone(null);
    setNotice(null);
    setStalls([]);
    if (!ev) return;
    let stop = false;
    setStallsLoading(true);
    browser()
      .from(stallTableOf(ev))
      .select("id, event_id, code, row, label, price, size, zone, status, hold_expires_at, tables")
      .eq("event_id", ev.id)
      .order("code")
      .then(({ data, error }: { data: unknown; error: { message: string } | null }) => {
        if (stop) return;
        if (!error) setStalls((data as unknown as StallRow[]) ?? []);
        setStallsLoading(false);
      })
      .catch(() => {
        if (!stop) setStallsLoading(false);
      });
    return () => {
      stop = true;
    };
  }, [ev]);

  const { states } = useStallRows(ev?.id ?? "", stalls, stallTableOf(ev));
  const view = ev && stalls.length > 0 ? toEventDoc(ev, stalls) : null;
  const mappedStalls = stalls.map(toStall);
  const counts: Record<StallState, number> = { available: 0, pending: 0, booked: 0 };
  for (const s of stalls) {
    const st = states[s.code] ?? "available";
    counts[st] += 1;
  }

  /** tables covered by the current pick (a unit may hold 1..3 tables) */
  const selectedTables = selected.reduce((n, s) => n + s.tables, 0);

  /** total = sum of the picked units' prices */
  const total = useMemo(() => {
    if (selected.length === 0) return 0;
    return selected.reduce((sum, s) => sum + s.price, 0);
  }, [selected]);

  function pick(stall: Stall, state: StallState) {
    if (state !== "available") return; // only available stalls can be booked
    const already = selected.some((s) => s.id === stall.id);
    // toggle in/out of the pick list — any number of tables may be booked
    setSelected((cur) =>
      already
        ? cur.filter((s) => s.id !== stall.id)
        : [...cur, stall].sort((a, b) => a.id.localeCompare(b.id)),
    );
    setNotice(null);
    setDone(null);
  }

  function validate() {
    const e: BookErrors = {};
    if (!form.name.trim()) e.name = "Enter the exhibitor name.";
    if (!form.firmName.trim()) e.firmName = "Enter the firm name.";
    if (!form.product.trim()) e.product = "Enter the product / category exhibited.";
    if (form.phone.replace(/\D/g, "").length < 10)
      e.phone = "Enter a 10-digit contact number.";
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      e.email = "Enter a valid email, or leave it blank.";
    setErrors(e);
    return e;
  }

  async function book(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      const first = (["name", "firmName", "product", "phone", "email"] as const).find(
        (k) => errs[k],
      );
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
          stallCodes: selected.map((s) => s.id),
          name: form.name.trim(),
          firmName: form.firmName.trim(),
          product: form.product.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || undefined,
        }),
      });
      if (res.status === 409) {
        const data = (await res.json().catch(() => null)) as {
          stalls?: string[];
        } | null;
        const contested = new Set(data?.stalls ?? []);
        setNotice(
          contested.size > 0
            ? `${[...contested].join(", ")} ${
                contested.size === 1 ? "was" : "were"
              } just taken — that ${contested.size === 1 ? "table" : "those tables"} came off your pick. Book the rest?`
            : "Those tables were just taken — pick different ones.",
        );
        setSelected((cur) => cur.filter((s) => !contested.has(s.id)));
        return;
      }
      if (!res.ok) {
        setNotice("Couldn't book those tables. Try again.");
        return;
      }
      const data = (await res.json()) as {
        reference: string;
        receiptNo: string | null;
      };
      setDone({ reference: data.reference, receiptNo: data.receiptNo });
      setSelected([]);
      setForm({ name: "", phone: "", email: "", firmName: "", product: "" });
      setErrors({});
    } catch {
      setNotice("Network error — the tables weren't booked. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminChrome
      title="Book Stalls"
      subtitle="Counter sale — book tables directly and issue the receipt on the spot."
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
          {/* event dropdown + live stall status, one line */}
          <SaleToolbar
            events={events}
            eventSlug={eventSlug}
            onPick={setEventSlug}
            counts={counts}
            selectedCount={selectedTables}
          />

          {ev && (
            <StallPicker
              loading={stallsLoading}
              doc={view}
              stalls={mappedStalls}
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
              total={total}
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
