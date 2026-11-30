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
   width (no scrolling). Instead of a zoom mode, hovering the plan opens
   an Amazon-style magnify panel: a second copy of the plan at ZOOM_X the
   displayed size, centred on the cursor (long-press does the same on
   touch). Outside Area / Kids Play / Food / Stage live in <OutsideMap>,
   swapped into the card by a button on the event page.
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
    On wide cards these grow through --u / --gx / --gy (set on the canvas
    from the measured card width) so the plan fills out taller/squarer. */
const U = 52;
const G = 7;
/** Gutter between the flanking columns and the centre — fits a price pill. */
const GUTTER = 68;
/** Width of a 14-item row (top / mid-lower) as a CSS calc on --u / --g. */
const ROW14 = "calc(14 * var(--u) + 13 * var(--g) * var(--gx))";
/** Split between the two Pathway arrows = width of the Till Room slot. */
const ROOM_SPLIT = "calc(var(--u) + 2 * var(--g) * var(--gx))";
/** Amazon-style magnify: panel size and magnification vs the displayed plan. */
const ZOOM_X = 2;
const PANEL_W = 400;
const PANEL_H = 280;

const BOX_STATE: Record<StallState, string> = {
  available:
    "border-blue-300 bg-white text-slate-800 hover:border-blue-500 hover:shadow-md",
  pending: "border-slate-300 bg-slate-50 text-slate-500",
  booked: "border-green-300 bg-green-50 text-green-700",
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
  onSelect,
}: {
  stall: Stall;
  state: StallState;
  selected: boolean;
  tall?: boolean;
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
        width: "var(--u)",
        height: tall ? "calc(var(--u) * var(--uth))" : "calc(var(--u) * var(--uh))",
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
        selected ? "text-indigo-600" : "text-slate-500"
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
  ctx,
}: {
  label: string;
  labelPos: LabelPos;
  tall?: boolean;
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
          ? "flex-row-reverse items-center gap-1.5"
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
      className="flex shrink-0 items-center justify-center rounded-[5px] border border-dashed border-slate-300 bg-slate-50 px-1 text-center text-[9px] leading-tight font-semibold text-slate-400"
    >
      Till Room
    </div>
  );
  const cls =
    labelPos === "below"
      ? "flex-col items-center gap-1"
      : "flex-col-reverse items-center gap-1";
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
  ctx,
}: {
  labels: string[];
  labelPos: LabelPos;
  ctx: Ctx;
}) {
  return (
    <div
      className="flex items-end justify-center"
      style={{ gap: "calc(var(--g) * var(--gx))" }}
    >
      {labels.map((lb, i) =>
        lb === "ROOM" ? (
          <RoomBlock key={`room-${i}`} labelPos={labelPos} />
        ) : (
          <Cell key={lb} label={lb} labelPos={labelPos} ctx={ctx} />
        ),
      )}
    </div>
  );
}

/** Flanking column (left = 1B/1A/1 tall boxes, right = 8A…11). */
function Column({
  labels,
  tall,
  ctx,
}: {
  labels: string[];
  tall?: boolean;
  ctx: Ctx;
}) {
  return (
    <div
      className="flex flex-col items-end justify-around"
      style={{ gap: "calc(var(--g) * var(--gy))" }}
    >
      {labels.map((lb) => (
        <Cell key={lb} label={lb} labelPos="left" tall={tall} ctx={ctx} />
      ))}
    </div>
  );
}

/** The two 2-box side stacks between the middle rows. */
function Stacks({ ctx }: { ctx: Ctx }) {
  return (
    <div
      className="flex items-start m-10 -m-6 justify-between"
      style={{ gap: "calc(var(--g) * var(--gx))" }}
    >
      <div className="flex flex-col" style={{ gap: "calc(var(--g) * var(--gy))" }}>
        {STACK_LEFT.map((lb) => (
          <Cell key={lb} label={lb} labelPos="left" ctx={ctx} />
        ))}
      </div>
      <div className="flex flex-col" style={{ gap: "calc(var(--g) * var(--gy))" }}>
        {STACK_RIGHT.map((lb) => (
          <Cell key={lb} label={lb} labelPos="right" ctx={ctx} />
        ))}
      </div>
    </div>
  );
}

/* ── static decoration: pathways + entry ───────────────────────────────── */

function Arrow() {
  return (
    <div className="relative h-0 flex-1 border-t border-slate-300">
      <span className="absolute -top-[3px] -left-px size-0 border-y-[3.5px] border-r-[6px] border-y-transparent border-r-slate-300" />
      <span className="absolute -top-[3px] -right-px size-0 border-y-[3.5px] border-l-[6px] border-y-transparent border-l-slate-300" />
    </div>
  );
}

function Pathways() {
  return (
    <div aria-hidden className="flex flex-col gap-0.5" style={{ width: ROW14 }}>
      <div className="flex" style={{ gap: ROOM_SPLIT }}>
        <Arrow />
        <Arrow />
      </div>
      <div
        className="flex text-[10px] italic text-slate-500"
        style={{ gap: ROOM_SPLIT }}
      >
        <span className="flex-1 text-center">Pathway</span>
        <span className="flex-1 text-center">Pathway</span>
      </div>
    </div>
  );
}

function EntryMarker() {
  return (
    <div
      aria-hidden
      className="absolute top-1/2 left-0 flex -translate-y-1/2 items-center gap-1.5 text-slate-500"
    >
      <span className="text-[11px] font-semibold italic">Entry</span>
      <svg
        width="9"
        height="24"
        viewBox="0 0 9 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M4.5 23V2M1.5 6L4.5 1.8L7.5 6" />
      </svg>
      <span className="h-6 w-px bg-slate-400" />
    </div>
  );
}

/* ── the plan ──────────────────────────────────────────────────────────── */

/** The full floor plan — rendered live in the card and again (scaled up,
    inert) inside the magnify panel. */
function PlanBody({ ctx }: { ctx: Ctx }) {
  return (
    <>
      {/* top row — 13 stalls + Till Room, numbers below */}
      <Row labels={TOP} labelPos="below" ctx={ctx} />
      <div
        style={{
          marginTop: "calc(1.5rem * var(--gy))",
          marginBottom: "calc(1.5rem * var(--gy))",
        }}
      >
        <Pathways />
      </div>

      {/* left column | centre | right column */}
      <div
        className="flex items-stretch justify-center"
        style={{ gap: "calc(var(--gu) * var(--gx))" }}
      >
        <Column labels={LEFT} tall ctx={ctx} />

        <div
          className="flex flex-col justify-center"
          style={{ gap: "calc(var(--g) * 1.5 * var(--gy))" }}
        >
          {/* middle-upper row — numbers above */}
          <Row labels={MID_UPPER} labelPos="above" ctx={ctx} />
          <Stacks ctx={ctx} />
          {/* middle-lower row — numbers below */}
          <Row labels={MID_LOWER} labelPos="below" ctx={ctx} />
        </div>

        <Column labels={RIGHT} ctx={ctx} />
      </div>

      <div
        style={{
          marginTop: "calc(1.5rem * var(--gy))",
          marginBottom: "calc(1.5rem * var(--gy))",
        }}
      >
        <Pathways />
      </div>

      {/* bottom row — 14 stalls + Till Room, numbers above, Entry at left */}
      <div className="relative flex w-full justify-center">
        <Row labels={BOTTOM} labelPos="above" ctx={ctx} />
        <EntryMarker />
      </div>
    </>
  );
}

const CANVAS_CLASS =
  "relative mx-auto flex w-max flex-col items-center gap-3 p-2";

/** Card width → layout multipliers (moderate growth toward square). */
function fitVars(wrapW: number, narrow: boolean) {
  const t = Math.min(1, Math.max(0, (wrapW - 900) / 600)); // 900px → 1500px
  return {
    u: Math.round(U + 8 * t), // box 52 → 60px
    gx: 1 + 0.1 * t, // horizontal gaps ×1 → ×1.1
    gy: narrow ? 1.4 : 1 + 0.5 * t, // more vertical air on small screens
  };
}

export function HallMap({ stalls, states, selectedIds, onSelect }: RowProps) {
  const [k, setK] = useState(1);
  const [natW, setNatW] = useState(0);
  const [natH, setNatH] = useState(0);
  const [vars, setVars] = useState({ u: U, gx: 1, gy: 1 });
  /** small screens: no magnify lens — native pinch/pan instead. */
  const [narrow, setNarrow] = useState(false);
  /** gallery-style gesture zoom (narrow only) + pan offset in wrapper px. */
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hint, setHint] = useState(false);
  /** cursor / finger position over the plan (as a fraction), or null. */
  const [lens, setLens] = useState<{ fx: number; fy: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const pressTimer = useRef<number | null>(null);
  const pressAt = useRef<{ x: number; y: number } | null>(null);
  const lensRef = useRef(false);
  const narrowRef = useRef(false);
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
  const dragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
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
    narrowRef.current = narrow;
  }, [k, zoom, narrow]);

  /* ≤762px → gesture zoom instead of the hover magnify; the hint shows on
     small screens until the first pinch. */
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
      setNatW(w);
      setNatH(canvas.offsetHeight);
      const next = fitVars(wrap.clientWidth, narrow);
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

  /* ── gestures: pinch zoom + one-finger pan (narrow screens only), and
        the hover / long-press magnify lens (everything else). ── */
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const pointAt = (clientX: number, clientY: number) => {
      const r = canvas.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return null;
      const fx = (clientX - r.left) / r.width;
      const fy = (clientY - r.top) / r.height;
      if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return null;
      return { fx, fy };
    };

    const onMove = (e: MouseEvent) => {
      if (narrowRef.current) return;
      const p = pointAt(e.clientX, e.clientY);
      setLens((prev) =>
        p ? (prev && prev.fx === p.fx && prev.fy === p.fy ? prev : p) : null,
      );
    };
    const onLeave = () => setLens(null);

    const clearPress = () => {
      if (pressTimer.current !== null) {
        window.clearTimeout(pressTimer.current);
        pressTimer.current = null;
      }
    };
    const onTouchStart = (e: TouchEvent) => {
      movedRef.current = 0;
      if (e.touches.length === 2) {
        /* start a pinch — anchor the point between the fingers */
        clearPress();
        setLens(null);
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
        dragRef.current = { x: t.clientX, y: t.clientY, px: panRef.current.x, py: panRef.current.y };
        return;
      }
      if (narrowRef.current) return; /* small screen: no lens */
      pressAt.current = { x: t.clientX, y: t.clientY };
      pressTimer.current = window.setTimeout(() => {
        pressTimer.current = null;
        const p = pointAt(t.clientX, t.clientY);
        if (p) {
          setLens(p);
          suppressClickAt.current = Date.now();
        }
      }, 450);
    };
    const onTouchMove = (e: TouchEvent) => {
      /* pinch in progress → track the two fingers */
      const pinch = pinchRef.current;
      if (pinch && e.touches.length === 2) {
        e.preventDefault();
        const [a, b] = e.touches;
        const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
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
            { x: drag.px + (t.clientX - drag.x), y: drag.py + (t.clientY - drag.y) },
            zoomRef.current,
          ),
        );
        return;
      }

      /* lens active — keep it under the finger, stop the page scrolling */
      if (lensRef.current) {
        e.preventDefault();
        const p = pointAt(t.clientX, t.clientY);
        if (p) setLens(p);
        return;
      }
      if (pressTimer.current === null) return;
      /* not yet a long-press: a real swipe cancels it */
      const start = pressAt.current;
      if (start && Math.hypot(t.clientX - start.x, t.clientY - start.y) > 12) {
        clearPress();
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      clearPress();
      if (lensRef.current) setLens(null);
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

    wrap.addEventListener("mousemove", onMove);
    wrap.addEventListener("mouseleave", onLeave);
    wrap.addEventListener("touchstart", onTouchStart, { passive: false });
    wrap.addEventListener("touchmove", onTouchMove, { passive: false });
    wrap.addEventListener("touchend", onTouchEnd);
    wrap.addEventListener("touchcancel", onTouchEnd);
    return () => {
      clearPress();
      wrap.removeEventListener("mousemove", onMove);
      wrap.removeEventListener("mouseleave", onLeave);
      wrap.removeEventListener("touchstart", onTouchStart);
      wrap.removeEventListener("touchmove", onTouchMove);
      wrap.removeEventListener("touchend", onTouchEnd);
      wrap.removeEventListener("touchcancel", onTouchEnd);
    };
  }, []);

  /* live values for the touch handlers without re-binding listeners. */
  useEffect(() => {
    lensRef.current = lens !== null;
    panRef.current = pan;
    hintRef.current = hint;
  }, [lens, pan, hint]);

  const ctx: Ctx = { byLabel, states, selectedIds, onSelect };

  /* magnified copy: scale vs natural size, centred on the lens point. */
  const s = k * ZOOM_X;
  const tx =
    natW * s <= PANEL_W
      ? (PANEL_W - natW * s) / 2
      : Math.min(
          0,
          Math.max(
            PANEL_W - natW * s,
            PANEL_W / 2 - (lens?.fx ?? 0.5) * natW * s,
          ),
        );
  const ty =
    natH * s <= PANEL_H
      ? (PANEL_H - natH * s) / 2
      : Math.min(
          0,
          Math.max(
            PANEL_H - natH * s,
            PANEL_H / 2 - (lens?.fy ?? 0.5) * natH * s,
          ),
        );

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
          /* a tap that fired the long-press lens must not select a stall */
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

      {/* Amazon-style magnify panel — opens in the quadrant opposite the
          cursor: bottom→top, top→bottom, left→right, right→left. */}
      {lens && (
        <div
          aria-hidden
          inert
          className={[
            "pointer-events-none absolute z-20 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl",
            lens.fy > 0.5 ? "top-1" : "bottom-1",
            lens.fx < 0.5 ? "right-1" : "left-1",
          ].join(" ")}
          style={{ width: PANEL_W, height: PANEL_H }}
        >
          <div
            className={CANVAS_CLASS}
            style={
              {
                "--u": `${vars.u}px`,
                "--g": `${G}px`,
                "--gx": vars.gx,
                "--gy": vars.gy,
                "--gu": `${GUTTER}px`,
                "--uh": "1",
                "--uth": "1.4",
                gap: `calc(12px * var(--gy))`,
                transform: `translate(${tx}px, ${ty}px) scale(${s})`,
                transformOrigin: "top left",
              } as CSSProperties
            }
          >
            <PlanBody ctx={ctx} />
          </div>
        </div>
      )}

      {/* one-time "Pinch to zoom" hint (small screens only) */}
      {narrow && hint && !lens && (
        <div
          aria-hidden
          className="pointer-events-none absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-slate-900/75 px-3 py-1.5 text-[11px] font-medium text-white shadow"
        >
          Pinch to zoom
        </div>
      )}
    </div>
  );
}
