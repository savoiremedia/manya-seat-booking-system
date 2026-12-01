"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type { Stall, StallState } from "@/lib/types";
import { STALL_STATE_LABEL } from "@/components/stall-glyph";

/* ── Final floor plan (Excalidraw) ───────────────────────────────────────
   Every stall is a box with its TABLE COUNT inside (1/2/3) and its STALL
   NUMBER outside — below / above / beside the box exactly as drawn.
   The plan is laid out at a natural size, then scaled to fit the card
   width (no scrolling). Small screens pinch/pan to zoom; larger screens
   just fit the card — there is no magnify panel. Outside Area / Kids
   Play / Food / Stage live in <OutsideMap>, swapped into the card by a
   button on the event page.
   These manifests are the source of truth for positions — they must match
   stalls.label seeded by migration 0015 (labels are unique). */

const TOP = [
  "2",
  "2A",
  "3",
  "3A",
  "4",
  "4A",
  "ROOM",
  "5",
  "5A",
  "6",
  "6A",
  "7",
  "7A",
  "8",
];
const LEFT = ["1B", "1A", "1"];
const RIGHT = ["8A", "9", "9A", "10", "10A", "11"];
const MID_UPPER = [
  "35",
  "34A",
  "34",
  "33A",
  "33",
  "32A",
  "32",
  "31A",
  "31",
  "30A",
  "30",
  "29A",
  "29",
  "28A",
  "28",
  "27A",
  "27",
  "26A",
  "26",
];
const STACK_LEFT = ["35A", "36"];
const STACK_RIGHT = ["25A", "25"];
const MID_LOWER = [
  "18",
  "18A",
  "19",
  "19A",
  "20",
  "20A",
  "21",
  "21A",
  "22",
  "22A",
  "23",
  "23A",
  "24",
  "24A",
];
const BOTTOM = [
  "17A",
  "17",
  "16A",
  "16",
  "15A",
  "15",
  "14A",
  "ROOM",
  "14",
  "13A",
  "13",
  "12A",
  "12",
  "11B",
  "11A",
];

/** Natural box size / gap in px — the canvas scales as a single piece.
    Boxes stay compact (no growth on wide cards) so the portrait plan is
    never oversized on large screens. */
const U = 52;
const G = 7;
/** Gutter between the flanking columns and the centre — fits a price pill. */
const GUTTER = 68;

const BOX_STATE: Record<StallState, string> = {
  available:
    "border-blue-600 bg-blue-500 text-white hover:border-blue-700 hover:shadow-md",
  pending: "border-slate-400 bg-slate-300 text-slate-800",
  booked: "border-green-600 bg-green-500 text-white",
};

/** Stall footprint in feet — Single 4×6 ft, 2 Tables 6×6 ft, 3 Tables 10×6 ft. */
export function unitSizeLabel(tables: number) {
  if (tables <= 1) return "4 ft × 6 ft";
  if (tables <= 2) return "6 ft × 6 ft";
  return "10 ft × 6 ft";
}

type LabelPos = "below" | "above" | "left" | "right";

type Ctx = {
  byLabel: Map<string, Stall>;
  states: Record<string, StallState>;
  selectedIds: string[];
  onSelect: (stall: Stall, state: StallState) => void;
};

type RowProps = {
  stalls: Stall[];
  states: Record<string, StallState>;
  selectedIds: string[];
  onSelect: (stall: Stall, state: StallState) => void;
};

/* ── one bookable stall: count inside, number outside ──────────────────── */

function Unit({
  stall,
  state,
  selected,
  tall,
  wide,
  onSelect,
}: {
  stall: Stall;
  state: StallState;
  selected: boolean;
  tall?: boolean;
  wide?: boolean;
  onSelect: (stall: Stall, state: StallState) => void;
}) {
  const clickable = state === "available" || selected;
  const n = stall.tables;
  return (
    <button
      type="button"
      disabled={!clickable}
      onClick={() => onSelect(stall, state)}
      aria-pressed={selected}
      aria-label={`Stall ${stall.label}, ${n} table${n > 1 ? "s" : ""}, ₹${stall.price.toLocaleString("en-IN")}, ${
        selected ? "Selected" : STALL_STATE_LABEL[state]
      }`}
      title={`Stall ${stall.label} · ${n} table${n > 1 ? "s" : ""} · ₹${stall.price.toLocaleString("en-IN")}`}
      style={{
        width: wide ? "calc(var(--u) * var(--uth))" : "var(--u)",
        height: tall
          ? "calc(var(--u) * var(--uth))"
          : "calc(var(--u) * var(--uh))",
      }}
      className={[
        "flex shrink-0 items-center justify-center rounded-[5px] border-2 px-1 text-center leading-none transition-all outline-none",
        selected
          ? "border-indigo-500 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-500 ring-offset-1"
          : BOX_STATE[state],
        clickable ? "cursor-pointer" : "cursor-not-allowed",
        "text-[13px] font-bold",
      ].join(" ")}
    >
      {n}T
    </button>
  );
}

function StallLabel({ stall, selected }: { stall: Stall; selected: boolean }) {
  return (
    <span
      className={`text-[12px] leading-none font-semibold ${
        selected ? "text-indigo-700" : "text-slate-700"
      }`}
    >
      {stall.label}
    </span>
  );
}

/** Box + its outside number, arranged per the drawing. */
function Cell({
  label,
  labelPos,
  tall,
  wide,
  ctx,
}: {
  label: string;
  labelPos: LabelPos;
  tall?: boolean;
  wide?: boolean;
  ctx: Ctx;
}) {
  const stall = ctx.byLabel.get(label);
  if (!stall) return null;
  const state = ctx.states[stall.id] ?? "available";
  const selected = ctx.selectedIds.includes(stall.id);
  const box = (
    <Unit
      stall={stall}
      state={state}
      selected={selected}
      tall={tall}
      wide={wide}
      onSelect={ctx.onSelect}
    />
  );
  const tag = <StallLabel stall={stall} selected={selected} />;
  const cls =
    labelPos === "below"
      ? "flex-col items-center gap-1"
      : labelPos === "above"
        ? "flex-col-reverse items-center gap-1"
        : labelPos === "left"
          ? "flex-row-reverse items-center gap-1"
          : "flex-row items-center gap-1.5";
  return (
    <div className={`flex ${cls}`}>
      {box}
      {tag}
    </div>
  );
}

/** Non-bookable Till Room block; the invisible spacer keeps rows aligned. */
function RoomBlock({ labelPos }: { labelPos: LabelPos }) {
  const spacer = (
    <span aria-hidden className="invisible text-[10px] leading-none">
      —
    </span>
  );
  const box = (
    <div
      style={{ width: "var(--u)", height: "calc(var(--u) * 1.25)" }}
      className="flex shrink-0 items-center justify-center rounded-[5px] border border-slate-700 bg-slate-400 px-1 text-center text-[10px] leading-tight font-bold text-slate-900"
    >
      Trial Room
    </div>
  );
  const cls =
    labelPos === "below"
      ? "flex-col items-center gap-1"
      : labelPos === "above"
        ? "flex-col-reverse items-center gap-1"
        : labelPos === "left"
          ? "flex-row-reverse items-center gap-1.5"
          : "flex-row items-center gap-1.5";
  return (
    <div className={`flex ${cls}`}>
      {box}
      {spacer}
    </div>
  );
}

function Row({
  labels,
  labelPos,
  wide,
  spread,
  ctx,
}: {
  labels: string[];
  labelPos: LabelPos;
  wide?: boolean;
  /** spread the cells across the full width (used by the top/bottom strips). */
  spread?: boolean;
  ctx: Ctx;
}) {
  return (
    <div
      className={`flex items-end ${spread ? "w-full justify-between" : "justify-center"}`}
      style={{ gap: "calc(var(--g) * var(--gx))" }}
    >
      {labels.map((lb, i) =>
        lb === "ROOM" ? (
          <RoomBlock key={`room-${i}`} labelPos={labelPos} />
        ) : (
          <Cell key={lb} label={lb} labelPos={labelPos} wide={wide} ctx={ctx} />
        ),
      )}
    </div>
  );
}

/** Vertical column of boxes — the portrait counterpart of Row. Fills the
    band height (justify-between) so every column's top and bottom line up. */
function VColumn({
  labels,
  labelSide,
  ctx,
}: {
  labels: string[];
  labelSide: "left" | "right";
  ctx: Ctx;
}) {
  return (
    <div
      className="flex flex-col  justify-between"
      style={{ gap: "calc(var(--g) * var(--gy))" }}
    >
      {labels.map((lb, i) =>
        lb === "ROOM" ? (
          <RoomBlock key={`room-${i}`} labelPos={labelSide} />
        ) : (
          <Cell key={lb} label={lb} labelPos={labelSide} ctx={ctx} />
        ),
      )}
    </div>
  );
}

/** The two 2-box side stacks — in the portrait plan they sit between the
    middle columns, spread top / bottom (rotated from the wide layout). */
function Stacks({ ctx }: { ctx: Ctx }) {
  return (
    <div
      className="flex flex-col items-center justify-between mx-10 "
      style={{ gap: "calc(var(--g) * var(--gy))" }}
    >
        <Row labels={STACK_RIGHT} labelPos="above" ctx={ctx} />
        <Row labels={STACK_LEFT} labelPos="below" ctx={ctx} />
    </div>
  );
}

/* ── static decoration: pathways + entry ───────────────────────────────── */

function VArrow() {
  return (
    <div className="relative w-0 flex-1 border-2 border-black">
      <span className="absolute -top-2 -left-[3.10px] size-0 border-x-[3.5px] border-b-[10px] border-x-transparent border-b-black" />
      <span className="absolute -bottom-2 -left-[3.10px] size-0 border-x-[3.5px] border-t-[10px] border-x-transparent border-t-black" />
    </div>
  );
}

/** Vertical pathway strip — two arrows + "Pathway" labels filling the main
    band (the rotated form of the old horizontal Pathways). */
function VerticalPathways() {
  return (
    <div aria-hidden className="flex flex-col items-center gap-5 self-stretch">
      <VArrow />
      <span className="text-[14px] font-black text-slate-900 uppercase">Pathway</span>
      <VArrow />
      <span className="text-[14px] font-black text-slate-900 uppercase">Pathway</span>
    </div>
  );
}

function EntryMarker() {
  return (
    <div aria-hidden className="flex items-center gap-2">
      <span className="rounded-[5px] bg-slate-800 px-4 py-2 text-sm font-bold uppercase text-white">
        Entry
      </span>
      <span className="h-10 w-px bg-slate-700" />
    </div>
  );
}

/* ── the plan ──────────────────────────────────────────────────────────── */

/** The full floor plan — rendered live in the card. */
function PlanBody({ ctx }: { ctx: Ctx }) {
  return (
    <>
      {/* entry — at the top of the hall, arrow pointing in */}
      <div className="flex w-full items-center">
        <EntryMarker />
      </div>

      {/* top strip — old right column (8A…11), spread across the width */}

      <Row labels={RIGHT} labelPos="below" spread ctx={ctx} />

      {/* main band: left column | pathway | centre | pathway | right column */}
      <div
        className="flex items-stretch justify-center my-14"
        style={{ gap: "calc(var(--g) * var(--gx))" }}
      >
        <VColumn labels={TOP} labelSide="right" ctx={ctx} />
        <VerticalPathways />
        <div
          className="flex items-stretch justify-center"
          style={{ gap: "calc(var(--g) * 1.5 * var(--gx))" }}
        >
          <VColumn labels={MID_UPPER} labelSide="left" ctx={ctx} />
          <div className="flex justify-between -my-5">

          <Stacks ctx={ctx} />
          </div>
          <VColumn labels={MID_LOWER} labelSide="right" ctx={ctx} />
        </div>
        <VerticalPathways />
        <VColumn labels={BOTTOM} labelSide="left" ctx={ctx} />
      </div>

      {/* bottom strip — old left column (1B,1A,1) wide boxes, spread */}

      {/* <div className="mt-32"> */}
        <Row labels={LEFT} labelPos="below" wide spread ctx={ctx} />
      {/* </div> */}
    </>
  );
}

const CANVAS_CLASS =
  "relative mx-auto flex w-max flex-col items-center gap-3 p-2";

/** Box size / gap multipliers from the card width. Boxes stay at their
    natural size so large screens never get oversized stalls; only small
    screens get extra vertical air for the labels. */
function fitVars(narrow: boolean) {
  return { u: U, gx: 1, gy: narrow ? 1.4 : 1 };
}

export function HallMap({ stalls, states, selectedIds, onSelect }: RowProps) {
  const [k, setK] = useState(1);
  const [natH, setNatH] = useState(0);
  const [vars, setVars] = useState({ u: U, gx: 1, gy: 1 });
  /** small screens: native pinch/pan zoom. */
  const [narrow, setNarrow] = useState(false);
  /** gallery-style gesture zoom (narrow only) + pan offset in wrapper px. */
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hint, setHint] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const kRef = useRef(1);
  const zoomRef = useRef(1);
  const panRef = useRef({ x: 0, y: 0 });
  const hintRef = useRef(false);
  const suppressClickAt = useRef(0);
  /** live pinch/drag bookkeeping (kept in refs — handlers never rebind). */
  const pinchRef = useRef<{
    dist: number;
    zoom: number;
    ax: number; // anchor point in natural canvas coords
    ay: number;
  } | null>(null);
  const dragRef = useRef<{
    x: number;
    y: number;
    px: number;
    py: number;
  } | null>(null);
  const movedRef = useRef(0);

  const byLabel = useMemo(
    () => new Map(stalls.map((s) => [s.label, s])),
    [stalls],
  );

  /** Unique table-count → price pairs shown in the header above the plan. */
  const priceRows = useMemo(() => {
    const m = new Map<number, number>();
    for (const s of stalls) m.set(s.tables, s.price);
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [stalls]);

  /* mirror state into refs for the non-rebinding touch handlers. */
  useEffect(() => {
    kRef.current = k;
    zoomRef.current = zoom;
  }, [k, zoom]);

  /* ≤762px → gesture zoom; the hint shows on small screens until the
     first pinch. */
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 762px)");
    const sync = () => {
      setNarrow(mq.matches);
      if (mq.matches) {
        try {
          setHint(!sessionStorage.getItem("hallmap-pinched"));
        } catch {
          setHint(true);
        }
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  /* one-time "Pinch to zoom" hint: shown on small screens until the first
     pinch (tracked in state + sessionStorage, never setState-in-effect). */
  const hintSeen = () => {
    try {
      sessionStorage.setItem("hallmap-pinched", "1");
    } catch {
      /* private mode — hint just reappears */
    }
  };

  /* Fit = scale the natural-size canvas down to the card width, and grow
     gaps / box size on wide cards so the plan reads closer to square. */
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const measure = () => {
      const w = canvas.offsetWidth || 1;
      setNatH(canvas.offsetHeight);
      const next = fitVars(narrow);
      setVars((v) =>
        v.u === next.u && v.gx === next.gx && v.gy === next.gy ? v : next,
      );
      if (wrap.clientWidth > 0) {
        setK(Math.min(1, wrap.clientWidth / w));
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [narrow]);

  /* clamp a pan offset so the zoomed plan can't be pulled past an edge. */
  const clampPan = (p: { x: number; y: number }, z: number) => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return p;
    const s = kRef.current * z;
    const dispW = canvas.offsetWidth * s;
    const dispH = canvas.offsetHeight * s;
    const wW = wrap.clientWidth;
    const wH = wrap.clientHeight;
    return {
      x: dispW <= wW ? 0 : Math.min(0, Math.max(wW - dispW, p.x)),
      y: dispH <= wH ? 0 : Math.min(0, Math.max(wH - dispH, p.y)),
    };
  };

  /* ── gestures: pinch zoom + one-finger pan (narrow screens only) ── */
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    const onTouchStart = (e: TouchEvent) => {
      movedRef.current = 0;
      if (e.touches.length === 2) {
        /* start a pinch — anchor the point between the fingers */
        if (hintRef.current) {
          setHint(false);
          hintSeen();
        }
        const [a, b] = e.touches;
        const r = wrap.getBoundingClientRect();
        const mx = (a.clientX + b.clientX) / 2 - r.left;
        const my = (a.clientY + b.clientY) / 2 - r.top;
        const s = kRef.current * zoomRef.current;
        pinchRef.current = {
          dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1,
          zoom: zoomRef.current,
          ax: (mx - panRef.current.x) / s,
          ay: (my - panRef.current.y) / s,
        };
        dragRef.current = null;
        return;
      }
      if (e.touches.length !== 1) return;
      pinchRef.current = null;
      const t = e.touches[0];
      if (zoomRef.current > 1) {
        /* zoomed → one finger pans the plan */
        dragRef.current = {
          x: t.clientX,
          y: t.clientY,
          px: panRef.current.x,
          py: panRef.current.y,
        };
        return;
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      /* pinch in progress → track the two fingers */
      const pinch = pinchRef.current;
      if (pinch && e.touches.length === 2) {
        e.preventDefault();
        const [a, b] = e.touches;
        const dist =
          Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
        const next = Math.min(4, Math.max(1, (pinch.zoom * dist) / pinch.dist));
        const r = wrap.getBoundingClientRect();
        const mx = (a.clientX + b.clientX) / 2 - r.left;
        const my = (a.clientY + b.clientY) / 2 - r.top;
        const s = kRef.current * next;
        movedRef.current += Math.abs(next - pinch.zoom) * 100;
        setZoom(next);
        setPan(clampPan({ x: mx - pinch.ax * s, y: my - pinch.ay * s }, next));
        return;
      }
      if (e.touches.length !== 1) return;
      const t = e.touches[0];

      /* zoomed → one-finger pan */
      const drag = dragRef.current;
      if (drag) {
        e.preventDefault();
        movedRef.current += Math.hypot(t.clientX - drag.x, t.clientY - drag.y);
        setPan(
          clampPan(
            {
              x: drag.px + (t.clientX - drag.x),
              y: drag.py + (t.clientY - drag.y),
            },
            zoomRef.current,
          ),
        );
        return;
      }

    };
    const onTouchEnd = (e: TouchEvent) => {
      if (movedRef.current > 8) {
        /* a real gesture — swallow the click that follows it */
        suppressClickAt.current = Date.now();
      }
      dragRef.current = null;
      if (e.touches.length < 2) pinchRef.current = null;
      /* back at fit → snap the pan home */
      if (e.touches.length === 0 && zoomRef.current <= 1) {
        setPan({ x: 0, y: 0 });
      }
    };

    wrap.addEventListener("touchstart", onTouchStart, { passive: false });
    wrap.addEventListener("touchmove", onTouchMove, { passive: false });
    wrap.addEventListener("touchend", onTouchEnd);
    wrap.addEventListener("touchcancel", onTouchEnd);
    return () => {
      wrap.removeEventListener("touchstart", onTouchStart);
      wrap.removeEventListener("touchmove", onTouchMove);
      wrap.removeEventListener("touchend", onTouchEnd);
      wrap.removeEventListener("touchcancel", onTouchEnd);
    };
  }, []);

  /* live values for the touch handlers without re-binding listeners. */
  useEffect(() => {
    panRef.current = pan;
    hintRef.current = hint;
  }, [pan, hint]);

  const ctx: Ctx = { byLabel, states, selectedIds, onSelect };

  return (
    <div className="relative">
      {/* table prices on top of the layout (not inside the seats) */}
      {priceRows.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2 px-3 py-2 text-[11px] font-semibold text-slate-600 bg-slate-50/60 rounded-xl border border-slate-100 mb-2">
          {priceRows.map(([n, price], i) => (
            <span key={n}>
              {i > 0 && <span className="mx-1 text-slate-400">·</span>}
              {n} table{n > 1 ? "s" : ""} · ₹{price.toLocaleString("en-IN")}
            </span>
          ))}
        </div>
      )}
      <div
        ref={wrapRef}
        onClickCapture={(e) => {
          /* a tap that followed a gesture must not select a stall */
          if (Date.now() - suppressClickAt.current < 500) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        className="overflow-hidden rounded-xl"
        style={{ height: natH * k, touchAction: zoom > 1 ? "none" : "pan-y" }}
      >
        <div
          ref={canvasRef}
          className={CANVAS_CLASS}
          style={
            {
              "--u": `${vars.u}px`,
              "--g": `${G}px`,
              "--gx": vars.gx,
              "--gy": vars.gy,
              "--gu": `${GUTTER}px`,
              "--uh": narrow ? "1.25" : "1",
              "--uth": narrow ? "2" : "1.7",
              gap: `calc(12px * var(--gy))`,
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${k * zoom})`,
              transformOrigin: "top left",
            } as CSSProperties
          }
        >
          <PlanBody ctx={ctx} />
        </div>
      </div>

      {/* "use hand to zoom seat layout" hint below the layout (small screens only) */}
      <p
        suppressHydrationWarning
        className={`mt-2 text-center text-[11px] text-slate-400 ${
          narrow && hint ? "block" : "hidden md:hidden"
        }`}
      >
        use hand to zoom seat layout
      </p>
    </div>
  );
}
