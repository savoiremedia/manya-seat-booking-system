"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, X } from "lucide-react";
import { StallMap, StallLegend } from "@/components/stall-map";
import { HallMap, unitSizeLabel } from "@/components/hall-map";
import { OutsideMap } from "@/components/outside-map";
import { StallGlyph } from "@/components/stall-glyph";
import { OrganizerContact } from "@/components/organizer-contact";
import { mmss, rupees } from "@/lib/format";
import { useStallRows } from "@/lib/realtime";
import type { EventBundle } from "@/lib/catalog";
import type { Stall, StallState } from "@/lib/types";

type Errors = Partial<Record<"name" | "firmName" | "product" | "email" | "phone", string>>;

function Countdown({
  expiresAt,
  onExpire,
}: {
  expiresAt: number;
  onExpire: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.round((expiresAt - now) / 1000));
  useEffect(() => {
    if (left <= 0 && !fired.current) {
      fired.current = true;
      onExpire();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);
  if (left <= 0) return null;
  return (
    <p className="text-xs font-semibold text-red-600">
      Tables held — {mmss(left)} left
    </p>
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
  placeholder,
  optional,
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
  placeholder?: string;
  optional?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700">
        {label}
        {optional && (
          <span className="ml-1 font-normal text-slate-400">(optional)</span>
        )}
      </label>
      <input
        id={id}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-err` : undefined}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-base outline-none transition-colors focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 ${
          error ? "border-red-400" : "border-slate-200"
        }`}
      />
      <div className="mt-1.5 min-h-4">
        {error && (
          <p id={`${id}-err`} className="text-xs text-red-600">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

interface Hold {
  reference: string;
  stallCodes: string[];
  expiresAt: number;
}

export function BookingFlow({ bundle }: { bundle: EventBundle }) {
  const ev = bundle.doc;
  const stalls = bundle.stalls;
  const router = useRouter();
  const stallPricing = ev.stallPricing;
  /** first event renders the horizontal hall plan; the rest keep the grid */
  const isHall = ev.floorPlan === "hall";

  const { states } = useStallRows(bundle.dbId, bundle.stallRows);

  const [picked, setPicked] = useState<Stall[]>([]);
  const [hold, setHold] = useState<Hold | null>(null);
  const [popupOpen, setPopupOpen] = useState(false);

  const [outsideOpen, setOutsideOpen] = useState(false);
  const [activeStall, setActiveStall] = useState<Stall | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState({
    name: "",
    firmName: "",
    product: "",
    phone: "",
    email: "",
  });
  /** payment mode chosen in the popup — advance (₹3,000 flat) or full (stall total) */
  const [paymentMode, setPaymentMode] = useState<"advance" | "full">("full");
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const liveStates = useMemo(() => {
    const next = { ...states };
    for (const s of picked) next[s.id] = "pending" as StallState;
    if (hold) {
      for (const code of hold.stallCodes) next[code] = "pending" as StallState;
    }
    return next;
  }, [states, picked, hold]);

  const counts = useMemo(() => {
    const c: Record<StallState, number> = {
      available: 0,
      pending: 0,
      booked: 0,
    };
    stalls.forEach(
      (s) => (c[liveStates[s.id] ?? "available"] += 1),
    );
    return c;
  }, [stalls, liveStates]);

  /** tables covered by the current pick (a unit may hold 1..3 tables) */
  const pickedTables = useMemo(
    () => picked.reduce((n, s) => n + s.tables, 0),
    [picked],
  );

  /** total = sum of the selected units' prices (no limit on tables) */
  const total = useMemo(
    () => picked.reduce((sum, s) => sum + s.price, 0),
    [picked],
  );

  /** amount that will be held and shown on the generated QR */
  const holdAmount = useMemo(() => {
    if (paymentMode === "advance") return 3000;
    return total;
  }, [paymentMode, total]);

  const pickedLabels = useMemo(
    () => picked.map((s) => s.label).join(", "),
    [picked],
  );

  /** per-unit price list — { "1": 12500, "2": 17000, "3": 21500 } */
  const unitPrices = useMemo(() => {
    const keys = Object.keys(stallPricing ?? {})
      .map(Number)
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => a - b);
    return keys.map((n) => ({
      n,
      price: stallPricing?.[String(n)] ?? 0,
    }));
  }, [stallPricing]);

  function onSelect(stall: Stall, state: StallState) {
    if (busy) return;
    const already = picked.find((s) => s.id === stall.id);
    if (already) {
      setPicked((cur) => cur.filter((s) => s.id !== stall.id));
      setNotice(null);
      return;
    }
    if (state !== "available") {
      setNotice(
        state === "booked"
          ? `${stall.label} is already booked.`
          : `${stall.label} is waiting for payment verification.`,
      );
      return;
    }
    setPicked((cur) =>
      [...cur, stall].sort((a, b) => a.id.localeCompare(b.id)),
    );
    setActiveStall(stall);
    setPopupOpen(true);
    setNotice(null);
    setErrors({});
  }

  const holdRef = useRef(hold);
  useEffect(() => {
    holdRef.current = hold;
  }, [hold]);
  const busyRef = useRef(false);

  function closePopup() {
    if (busyRef.current) return;
    setPopupOpen(false);
    const ref = holdRef.current?.reference;
    if (!ref) return;
    holdRef.current = null;
    setHold(null);
    setPicked([]);
    setForm({ name: "", firmName: "", product: "", phone: "", email: "" });
    setPaymentMode("full");
    setErrors({});
    setNotice(null);
    fetch(`/api/bookings/${ref}`, { method: "DELETE" }).catch(() => {});
  }

  useEffect(() => {
    if (!popupOpen) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>("#f-name")?.focus();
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
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, [popupOpen]);

  const onExpire = useCallback(() => {
    holdRef.current = null;
    setHold(null);
    setPicked([]);
    setPopupOpen(false);
    setNotice(
      "Your hold expired — those tables are free again. Select them if you still want them.",
    );
    setForm({ name: "", firmName: "", product: "", phone: "", email: "" });
  }, []);

  function validate(): Errors {
    const e: Errors = {};
    if (!form.name.trim()) e.name = "Enter the exhibitor name.";
    if (!form.firmName.trim()) e.firmName = "Enter your firm name.";
    if (!form.product.trim()) e.product = "Tell us what you are exhibiting.";
    if (
      form.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())
    )
      e.email = "Enter a valid email, or leave it blank.";
    if (form.phone.replace(/\D/g, "").length < 10)
      e.phone = "Enter a 10-digit contact number.";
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
    const first = (["name", "firmName", "product", "phone", "email"] as const).find(
      (k) => e[k],
    );
    if (first) {
      document.getElementById(`f-${first}`)?.focus();
      return;
    }
    if (busy) return;
    if (picked.length === 0) {
      setNotice("Pick at least one table.");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventSlug: ev.id,
          stallCodes: picked.map((s) => s.id),
          name: form.name.trim(),
          firmName: form.firmName.trim(),
          product: form.product.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          paymentMode,
        }),
      });
      if (res.status === 409) {
        const data = (await res.json().catch(() => null)) as {
          stalls?: string[];
        } | null;
        const contested = new Set(data?.stalls ?? []);
        setPicked((cur) => cur.filter((s) => !contested.has(s.id)));
        setNotice(
          contested.size > 0
            ? `${[...contested].join(", ")} ${
                contested.size === 1 ? "was" : "were"
              } just taken. Adjust and try again.`
            : "Those tables were just taken — pick different ones.",
        );
        return;
      }
      if (!res.ok) {
        setNotice("Couldn't hold those tables. Please try again.");
        return;
      }
      const data = (await res.json()) as { reference: string };
      setPopupOpen(false);
      router.push(`/booking/${data.reference}`);
    } catch {
      setNotice("Network error — your details weren't saved. Try again.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const popupTitle =
    picked.length > 1 || pickedTables > 1
      ? `Book ${pickedTables} Tables`
      : `Book ${activeStall?.label ?? picked[0]?.label ?? "a Table"}`;

  return (
    <div className="relative">
      <div className="relative mx-auto w-full max-w-7xl px-3 pt-4 pb-28 sm:px-8 sm:pt-8 lg:pb-16">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:border-slate-300 hover:text-slate-900"
        >
          <ChevronLeft className="size-4" /> All Events
        </Link>

        {/* ——— event header card ——— */}
        <div className="mt-4 rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-xs sm:mt-5 sm:px-8 sm:py-7">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {[ev.date, ev.time, `${ev.venue}, ${ev.city}`].map((t) => (
              <span
                key={t}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 sm:text-xs"
              >
                {t}
              </span>
            ))}
          </div>
          <h1 className="mt-2.5 text-xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            {ev.name}
          </h1>
          <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-slate-600 sm:text-sm">
            {ev.tagline}
          </p>
        </div>

        {/* ——— stall setup & instructions: before the layout ——— */}
        {isHall ? (
          <section className="mt-6 px-4 py-6 sm:mt-8 sm:px-8">
            <h2 className="text-base font-bold text-slate-900 sm:text-lg">
              Stall Setup &amp; Instructions
            </h2>
            <div className="mt-3 space-y-2 text-sm leading-relaxed text-slate-600">
              <p>
                Table arrangement: single table – straight setup; 2 tables – L-shape
                setup; 3 tables – L-shape setup. Table size: 4 ft × 2 ft each.
              </p>
              <p>
                Stall space &amp; dimensions: Single Table Stall – 4 ft × 6 ft; 2
                Tables Stall – 6 ft × 6 ft; 3 Tables Stall – 10 ft × 6 ft. Each stall
                includes tables, covers and 2 chairs per stall.
              </p>
              <p>
                Display setup: exhibitors may bring racks and display stands within
                allotted stall dimensions, provided they do not obstruct neighbouring
                stalls or walkways.
              </p>
            </div>
          </section>
        ) : (
          <h3 className="mt-6 text-xs font-bold uppercase tracking-wider text-slate-400 sm:text-sm">
            Layout Coming Soon
          </h3>
        )}

        {/* ——— stall map + booking summary ——— */}
        <div className="mt-4 grid gap-6 sm:mt-6 lg:grid-cols-[1fr_22rem]">
          {/* stall map card */}
          {isHall ? (
            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs sm:p-6">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 sm:pb-4">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 sm:text-base">
                    Exhibition Floor Plan
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 sm:text-xs">
                    {outsideOpen
                      ? "Everything outside the hall — tap Seats to go back"
                      : "Hover the plan to magnify it (long-press on mobile) — tap an available (blue) box to book"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOutsideOpen((v) => !v)}
                  className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-600 transition-colors hover:bg-slate-100 sm:text-xs"
                >
                  {outsideOpen ? "See Seat Layout" : "See Outside Area"}
                </button>
              </div>

              <div className="py-4 sm:py-6">
                {outsideOpen ? (
                  <OutsideMap onShowHall={() => setOutsideOpen(false)} />
                ) : (
                  <HallMap
                    stalls={stalls}
                    states={liveStates}
                    selectedIds={picked.map((s) => s.id)}
                    onSelect={onSelect}
                  />
                )}
              </div>

              {notice && !popupOpen && (
                <p className="mx-4 mb-4 rounded-lg border-l-4 border-red-400 bg-red-50 px-4 py-3 text-sm text-red-700 sm:mx-6">
                  {notice}
                </p>
              )}

              {/* picked-table chip rail (mobile only) */}
              {picked.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto border-t border-slate-100 px-4 py-3 sm:px-6 lg:hidden">
                  {picked.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        setPicked((cur) =>
                          cur.filter((p) => p.id !== s.id)
                        )
                      }
                      aria-label={`Remove ${s.label}`}
                      className="flex shrink-0 items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:border-indigo-400"
                    >
                      {s.label}
                      <X size={12} strokeWidth={2.5} aria-hidden />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPicked([])}
                    className="shrink-0 rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-500 underline underline-offset-2 transition-colors hover:text-slate-900"
                  >
                    Clear all
                  </button>
                </div>
              )}
            </div>
          ) : null}

          {/* desktop booking-summary aside */}
          <aside className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="flex items-center justify-between gap-3 bg-slate-900 px-5 py-3.5 text-white">
                <span className="text-sm font-semibold">Booking Summary</span>
                <span className="text-xs text-slate-300">
                  {pickedTables} table{pickedTables === 1 ? "" : "s"} selected
                </span>
              </div>

              <div className="border-b border-slate-100 px-5 py-4">
                <p className="text-base font-bold text-slate-900">{ev.name}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {ev.date} · {ev.time}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {ev.venue}, {ev.city}
                </p>
              </div>

              {/* per-unit price list */}
              <div className="border-b border-slate-100 px-5 py-4">
                <p className="mb-2 text-xs font-semibold text-slate-700">
                  Table Pricing
                </p>
                {unitPrices.map((u) => (
                  <div
                    key={u.n}
                    className="flex items-center justify-between rounded-md px-2 py-1.5 text-xs text-slate-600"
                  >
                    <span>
                      {u.n} table{u.n > 1 ? "s" : ""}
                    </span>
                    <span>₹{u.price.toLocaleString("en-IN")}</span>
                  </div>
                ))}
                <p className="mt-2 text-[11px] leading-snug text-slate-500">
                  Price per stall — select as many tables as you need.
                </p>
              </div>

              <div className="border-b border-slate-100 px-5 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-xs font-semibold text-slate-700">
                    Selected Tables
                  </p>
                  {picked.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPicked([])}
                      className="text-xs text-indigo-600 transition-colors hover:text-indigo-800"
                    >
                      Clear all
                    </button>
                  )}
                </div>
                {picked.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No tables selected — tap an available (blue) table above.
                  </p>
                ) : (
                  <ul className="mt-2.5 divide-y divide-slate-100">
                    {picked.map((s) => (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() =>
                            setPicked((cur) =>
                              cur.filter((p) => p.id !== s.id),
                            )
                          }
                          aria-label={`Remove ${s.label}`}
                          className="flex w-full items-center justify-between py-2 text-xs font-medium text-slate-800 transition-colors hover:text-red-600"
                        >
                          <span className="font-semibold">{s.label}</span>
                          <X
                            size={14}
                            className="text-slate-400 hover:text-red-600"
                            aria-hidden
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="bg-slate-50/50 px-5 py-4">
                <div className="flex items-baseline justify-between border-b border-slate-200 pb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Amount Payable
                  </span>
                  <span className="text-2xl font-bold text-slate-900">
                    {rupees(holdAmount)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={picked.length === 0}
                  onClick={() => setPopupOpen(true)}
                  className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                >
                  {picked.length === 0
                    ? "Select tables to continue"
                    : `Book Now · ${rupees(holdAmount)} →`}
                </button>
                <p className="mt-2 text-center text-xs text-slate-500">
                  Tables held for 15 minutes once you proceed
                </p>
              </div>
            </div>
          </aside>
        </div>

        <div className="mt-8 shrink-0">
          <StallLegend counts={{ ...counts, selected: pickedTables }} />
        </div>

        {/* ——— stall booking terms & conditions: before the footer ——— */}
        <section className="mt-8 px-4 py-6 sm:mt-10 sm:px-8">
          <h2 className="text-base font-bold text-slate-900 sm:text-lg">
            Stall Booking – Terms &amp; Conditions
          </h2>
          <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1 text-sm leading-relaxed text-slate-600">
            <ol className="list-decimal space-y-1 pl-4">
              <li>
                Pre-Shoot Requirement: a pre-shoot is compulsory for all exhibitors.
                Exhibitors who fail to attend or complete the pre-shoot will be
                charged an additional fee of ₹2,000. This charge is mandatory, with
                no exceptions.
              </li>
              <li>
                Advance Payment &amp; Cancellation Policy: once the advance payment
                has been made, the stall booking is considered confirmed. If an
                exhibitor cancels after making the advance payment, the amount paid
                will be strictly non-refundable.
              </li>
              <li>
                Balance Payment Deadline: the remaining balance must be cleared at
                least 7 days before the commencement of the exhibition. If not
                received in time, the booking will be released, the stall made
                available to another exhibitor, and the advance will remain strictly
                non-refundable.
              </li>
              <li>
                Stall Setup &amp; Electricity Requirements: exhibitors must complete
                setup within designated timings. Electricians or lighting technicians
                must be arranged at the exhibitor&apos;s own expense. All lighting and
                electrical work must be completed one day before the exhibition; none
                is permitted during exhibition hours.
              </li>
              <li>
                Stall Layout &amp; Allocation: the stall layout is subject to change.
                Manya Exhibitions reserves the right to make modifications and
                requests cooperation from exhibitors regarding changes.
              </li>
              <li>
                Acceptance of Terms: by confirming the booking and making the
                advance payment, the exhibitor acknowledges that they have read,
                understood and agreed to all the above terms.
              </li>
            </ol>
            <p className="pt-1 font-semibold text-slate-700">
              Manya Exhibitions reserves the right to enforce these policies
              strictly.
            </p>
            <p className="text-slate-600">Thank you for choosing Manya Exhibitions.</p>
          </div>
        </section>
      </div>

      {/* ——— mobile sticky bar ——— */}
      {picked.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-xl backdrop-blur-md sm:inset-x-4 sm:bottom-4 sm:rounded-2xl sm:border lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900">
                {pickedTables}{" "}
                {pickedTables === 1 ? "table" : "tables"} selected
              </p>
              <p className="mt-0.5 truncate text-sm font-bold text-indigo-600">
                {pickedLabels} · {rupees(holdAmount)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPopupOpen(true)}
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 active:translate-y-px"
            >
              Book {rupees(holdAmount)} →
            </button>
          </div>
        </div>
      )}

      {/* ——— booking popup ——— */}
      {popupOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center sm:justify-center sm:p-4">
          <div
            aria-label="Close"
            tabIndex={-1}
            onClick={closePopup}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            className="relative z-10 max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-xl pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
              <div className="min-w-0">
                <h2 id="confirm-title" className="text-lg font-bold text-white">
                  {popupTitle}
                </h2>
                <p className="mt-0.5 text-xs text-slate-300">
                  {pickedLabels} · {rupees(holdAmount)}
                </p>
              </div>
              <button
                type="button"
                onClick={closePopup}
                aria-label="Close"
                className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
              >
                <X size={18} aria-hidden />
              </button>
            </div>

            <form onSubmit={submit} noValidate className="p-6">
              {/* stall info */}
           

              {/* table picker */}
              <fieldset className="mb-4">
                <legend className="mb-2 text-xs font-semibold text-slate-700">
                  Your tables
                </legend>
                <div
                  className={`flex flex-wrap gap-2 ${
                    isHall ? "max-h-40 overflow-y-auto pr-1" : ""
                  }`}
                >
                  {stalls.map((s) => {
                    const state = liveStates[s.id] ?? "available";
                    const on = picked.some((p) => p.id === s.id);
                    const clickable = state === "available" || on;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        disabled={!clickable}
                        onClick={() => onSelect(s, state)}
                        aria-pressed={on}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed ${
                          on
                            ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                            : state === "booked"
                              ? "border-green-200 bg-green-50 text-green-700"
                              : state === "pending"
                                ? "border-slate-200 bg-white text-slate-500"
                                : "border-blue-200 bg-blue-50 text-blue-700 hover:border-blue-400"
                        }`}
                      >
                        {s.label} · {s.tables} {s.tables > 1 ? "tables" : "table"} ·{" "}
                        {unitSizeLabel(s.tables)}
                        {on ? " ✓" : ""}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {/* pricing breakdown */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Total Payable
                  </span>
                  <span className="text-xl font-bold text-slate-900">
                    {rupees(holdAmount)}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {pickedTables} table{pickedTables === 1 ? "" : "s"} · pay now{" "}
                  {rupees(holdAmount)}
                  {paymentMode === "full"
                    ? ""
                    : " (advance — remaining balance payable before the exhibition)"}
                </p>

                {hold && (
                  <div className="mt-2.5 border-t border-slate-200 pt-2.5">
                    <Countdown expiresAt={hold.expiresAt} onExpire={onExpire} />
                  </div>
                )}
              </div>

              {/* exhibitor details */}
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Field
                  id="f-name"
                  label="Exhibitor Name"
                  value={form.name}
                  error={errors.name}
                  autoComplete="name"
                  placeholder="Full name"
                  onChange={(v) => setForm((f) => ({ ...f, name: v }))}
                  onBlur={() => onBlur("name")}
                />
                <Field
                  id="f-firmName"
                  label="Firm / Company Name"
                  value={form.firmName}
                  error={errors.firmName}
                  autoComplete="organization"
                  placeholder="Your firm"
                  onChange={(v) => setForm((f) => ({ ...f, firmName: v }))}
                  onBlur={() => onBlur("firmName")}
                />
                <div className="sm:col-span-2">
                  <Field
                    id="f-product"
                    label="Product / Category Exhibited"
                    value={form.product}
                    error={errors.product}
                    placeholder="e.g. Handloom textiles, jewellery, software"
                    onChange={(v) => setForm((f) => ({ ...f, product: v }))}
                    onBlur={() => onBlur("product")}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="f-paymentMode" className="block text-xs font-semibold text-slate-700">
                    Payment Mode
                  </label>
                  <select
                    id="f-paymentMode"
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as "advance" | "full")}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-base outline-none transition-colors focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="full">Full Payment · ₹{total.toLocaleString("en-IN")}</option>
                    <option value="advance">Advance Payment · ₹3,000</option>
                  </select>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    The QR will show the selected amount — ₹
                    {holdAmount.toLocaleString("en-IN")}.
                  </p>
                </div>
                <Field
                  id="f-phone"
                  label="Contact Number"
                  type="tel"
                  inputMode="tel"
                  value={form.phone}
                  error={errors.phone}
                  autoComplete="tel"
                  placeholder="10-digit mobile"
                  onChange={(v) => setForm((f) => ({ ...f, phone: v }))}
                  onBlur={() => onBlur("phone")}
                />
                <Field
                  id="f-email"
                  label="Email"
                  type="email"
                  inputMode="email"
                  value={form.email}
                  error={errors.email}
                  autoComplete="email"
                  optional
                  placeholder="For the receipt"
                  onChange={(v) => setForm((f) => ({ ...f, email: v }))}
                  onBlur={() => onBlur("email")}
                />
              </div>

              {notice && (
                <p
                  role="alert"
                  className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
                >
                  {notice}
                </p>
              )}

              <button
                type="submit"
                disabled={busy || picked.length === 0}
                aria-busy={busy}
                className="mt-5 w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
              >
                {busy ? "Processing…" : `Confirm & Pay ${rupees(holdAmount)} →`}
              </button>
              <p className="mt-2 text-center text-xs text-slate-500">
                Tables are held for 15 minutes once you proceed.
              </p>

              {/* ——— manya exhibitions contact ——— */}
              <div className="mt-6">
                <OrganizerContact />
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
