"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { StallLegend } from "@/components/stall-map";
import { useStallRows } from "@/lib/realtime";
import { stallTableOf } from "@/lib/db";
import { rupees } from "@/lib/format";
import type { EventBundle } from "@/lib/catalog";
import type { Stall, StallState } from "@/lib/types";
import type { Hold } from "@/components/booking/countdown";
import { EventHeader } from "@/components/booking/event-header";
import { StallInstructions } from "@/components/booking/stall-instructions";
import { MapCard } from "@/components/booking/map-card";
import { BookingSummary } from "@/components/booking/booking-summary";
import { TermsSection } from "@/components/booking/terms";
import { BookPopup } from "@/components/booking/book-popup";

/** Booking page shell: holds all flow state, composes the parts in
 *  components/booking/. */
export function BookingFlow({ bundle }: { bundle: EventBundle }) {
  const ev = bundle.doc;
  const stalls = bundle.stalls;
  const stallPricing = ev.stallPricing;
  /** first event renders the horizontal hall plan; the rest keep the grid */
  const isHall = ev.floorPlan === "hall";
  /** Regency Antillia — the 95-stall plan in event2stall */
  const isAntilia = ev.floorPlan === "antilia";

  const { states } = useStallRows(
    bundle.dbId,
    bundle.stallRows,
    stallTableOf({ stall_table: ev.stallTable }),
  );

  const [picked, setPicked] = useState<Stall[]>([]);
  const [hold, setHold] = useState<Hold | null>(null);
  const [popupOpen, setPopupOpen] = useState(false);
  const [outsideOpen, setOutsideOpen] = useState(false);
  const [activeStall, setActiveStall] = useState<Stall | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusyState] = useState(false);
  /** payment mode chosen in the popup — advance (flat ₹3,000, or 15% of the
      total for Antillia) or full (stall total); lives here because the
      payable amount feeds the summary and floating button too */
  const [paymentMode, setPaymentMode] = useState<"advance" | "full">("full");

  const holdRef = useRef(hold);
  useEffect(() => {
    holdRef.current = hold;
  }, [hold]);
  const busyRef = useRef(false);
  /** busy setter that also flips the sync guard closePopup checks */
  const setBusy = useCallback((b: boolean) => {
    busyRef.current = b;
    setBusyState(b);
  }, []);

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
    stalls.forEach((s) => (c[liveStates[s.id] ?? "available"] += 1));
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

  /** advance due now: 15% of the stall total for Antillia, flat elsewhere */
  const advanceAmount = useMemo(
    () => (isAntilia ? Math.round(total * 0.5) : 3000),
    [isAntilia, total],
  );

  /** amount that will be held and shown on the generated QR */
  const holdAmount = useMemo(() => {
    if (paymentMode === "advance") return advanceAmount;
    return total;
  }, [paymentMode, total, advanceAmount]);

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
    setNotice(null);
  }

  const removePicked = useCallback((id: string) => {
    setPicked((cur) => cur.filter((p) => p.id !== id));
  }, []);

  const clearPicked = useCallback(() => setPicked([]), []);

  function closePopup() {
    if (busyRef.current) return;
    setPopupOpen(false);
    const ref = holdRef.current?.reference;
    if (!ref) return;
    holdRef.current = null;
    setHold(null);
    setPicked([]);
    setNotice(null);
    setPaymentMode("full");
    fetch(`/api/bookings/${ref}`, { method: "DELETE" }).catch(() => {});
  }

  const onExpire = useCallback(() => {
    holdRef.current = null;
    setHold(null);
    setPicked([]);
    setPopupOpen(false);
    setNotice(
      "Your hold expired — those tables are free again. Select them if you still want them.",
    );
  }, []);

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
        <EventHeader ev={ev} />

        {/* ——— stall setup & instructions: before the layout ——— */}
        <StallInstructions show={isHall || isAntilia} />

        {/* ——— stall map + booking summary ——— */}
        <div className="mt-4 grid gap-6 sm:mt-6 lg:grid-cols-[1fr_22rem]">
          {isHall || isAntilia ? (
            <MapCard
              isHall={isHall}
              isAntilia={isAntilia}
              outsideOpen={outsideOpen}
              onToggleOutside={() => setOutsideOpen((v) => !v)}
              stalls={stalls}
              liveStates={liveStates}
              picked={picked}
              onSelect={onSelect}
              onRemove={removePicked}
              onClear={clearPicked}
              notice={popupOpen ? null : notice}
            />
          ) : null}

          <BookingSummary
            ev={ev}
            picked={picked}
            pickedTables={pickedTables}
            holdAmount={holdAmount}
            unitPrices={unitPrices}
            onClear={clearPicked}
            onRemove={removePicked}
          />
        </div>

        <div className="mt-8 shrink-0">
          <StallLegend counts={{ ...counts, selected: pickedTables }} />
        </div>

        {/* ——— stall booking terms & conditions: before the footer ——— */}
        {isAntilia ? (
          <TermsSection event="antilia" />
        ) : (
          <TermsSection event="kalyan" />
        )}
      </div>

      {/* ——— floating book button — opens the popup only when clicked ——— */}
      {picked.length > 0 && (
        <button
          type="button"
          onClick={() => setPopupOpen(true)}
          aria-label={`Book ${pickedLabels} · ${rupees(holdAmount)}`}
          className="fixed bottom-6 right-6 z-40 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-xl transition-colors hover:bg-indigo-700 active:translate-y-px sm:px-6 sm:py-3.5"
        >
          Book {pickedTables} {pickedTables === 1 ? "table" : "tables"} ·{" "}
          {rupees(holdAmount)} →
        </button>
      )}

      {/* ——— booking popup ——— */}
      {popupOpen && (
        <BookPopup
          eventSlug={ev.id}
          title={popupTitle}
          isHall={isHall}
          stalls={stalls}
          liveStates={liveStates}
          picked={picked}
          pickedLabels={pickedLabels}
          pickedTables={pickedTables}
          total={total}
          advanceAmount={advanceAmount}
          holdAmount={holdAmount}
          hold={hold}
          notice={notice}
          busy={busy}
          paymentMode={paymentMode}
          setPaymentMode={setPaymentMode}
          setBusy={setBusy}
          setNotice={setNotice}
          onTogglePick={onSelect}
          onRemove={removePicked}
          onClear={clearPicked}
          onExpire={onExpire}
          onCancel={closePopup}
          onSubmitted={() => setPopupOpen(false)}
        />
      )}
    </div>
  );
}
