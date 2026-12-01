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
   width (no scrolling). Small screens pinch/pan to zoom; large screens
   (≥1024px) get a sticky VS Code-style minimap: a thumbnail of the plan
   with a viewfinder over the visible slice — click / drag to jump.
   Outside Area / Kids Play / Food / Stage live in <OutsideMap>, swapped
   into the card by a button on the event page.
   These manifests are the source of truth for positions — they must match
   stalls.label seeded by migration 0015 (labels are unique). */

const TOP = [
  "8",
  "7A",
  "7",
  "6A",
  "6",
  "5A",
  "5",
  "ROOM",
  "4A",
  "4",
  "3A",
  "3",
  "2A",
  "2",
];

const LEFT = ["1B", "1A", "1"];

const RIGHT = ["8A", "9", "9A", "10", "10A", "11"];
const MID_UPPER = [
  "26",
  "26A",
  "27",
  "27A",
  "28",
  "28A",
  "29",
  "29A",
  "30",
  "30A",
  "31",
  "31A",
  "32",
  "32A",
  "33",
  "33A",
  "34",
  "34A",
  "35",
];
const STACK_LEFT = ["35A", "36"];
const STACK_RIGHT = ["25A", "25"];
const MID_LOWER = [
  "24A",
  "24",
  "23A",
  "23",
  "22A",
  "22",
  "21A",
  "21",
  "20A",
  "20",
  "19A",
  "19",
  "18A",
  "18",
];
const BOTTOM = [
  "11A",
  "11B",
  "12",
  "12A",
  "13",
  "13A",
  "14",
  "ROOM",
  "14A",
  "15",
  "15A",
  "16",
  "16A",
  "17",
  "17A",
];

/** Natural box size / gap in px — the canvas scales as a single piece.
    Boxes stay compact (no growth on wide cards) so the portrait plan is
    never oversized on large screens. */
const U = 52;
const G = 7;
/** Gutter between the flanking columns and the centre — fits a price pill. */
const GUTTER = 68;
/** Minimap (large screens): thumbnail width in px — the plan scales to fit. */
const MM_W = 148;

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
      <span className="text-[14px] font-black text-slate-900 uppercase">
        Pathway
      </span>
      <VArrow />
      <span className="text-[14px] font-black text-slate-900 uppercase">
        Pathway
      </span>
    </div>
  );
}

function EntryMarker() {
  return (
    <div aria-hidden className="flex items-center gap-2">
      <span className="rounded-[5px] bg-slate-800 px-6 py-4 text-sm font-bold uppercase text-white">
        Entry
      </span>
    </div>
  );
}

/* ── the plan ──────────────────────────────────────────────────────────── */

/** The full floor plan — rendered live in the card. */
function PlanBody({ ctx }: { ctx: Ctx }) {
  return (
    <>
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

      {/* bottom strip — old left column (1B,1A,1) wide boxes, spread;
          entry sits to the left of slot 1, on the same row */}
      <div className="flex w-full items-start justify-between gap-3">
        <div className="flex-1">
          <Row labels={LEFT} labelPos="below" wide spread ctx={ctx} />
        </div>
        <div className="ml-18">
          <EntryMarker />
        </div>
      </div>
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
  const [natW, setNatW] = useState(0);
  const [natH, setNatH] = useState(0);
  const [vars, setVars] = useState({ u: U, gx: 1, gy: 1 });
  /** small screens: native pinch/pan zoom. */
  const [narrow, setNarrow] = useState(false);
  /** ≥1024px: sticky VS Code-style minimap for navigating the tall plan. */
  const [wide, setWide] = useState(false);
  /** gallery-style gesture zoom (narrow only) + pan offset in wrapper px. */
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hint, setHint] = useState(false);
  /** minimap visibility (large screens) — remembered across reloads. */
  const [mmOpen, setMmOpen] = useState(() => {
    try {
      return sessionStorage.getItem("hallmap-minimap") !== "closed";
    } catch {
      return true;
    }
  });
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  /** minimap (large screens): thumbnail box + viewfinder overlay. */
  const mmRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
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
    const mqw = window.matchMedia("(min-width: 1024px)");
    const sync = () => {
      setNarrow(mq.matches);
      setWide(mqw.matches);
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
    mqw.addEventListener("change", sync);
    return () => {
      mq.removeEventListener("change", sync);
      mqw.removeEventListener("change", sync);
    };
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

  const setMinimap = (open: boolean) => {
    setMmOpen(open);
    try {
      sessionStorage.setItem("hallmap-minimap", open ? "open" : "closed");
    } catch {
      /* private mode — choice just won't persist */
    }
  };

  /* Minimap (large screens): keep the viewfinder over the visible slice of
     the plan. Scroll listeners write straight to the DOM — no re-render. */
  useEffect(() => {
    if (!wide || !mmOpen) return;
    const update = () => {
      const wrap = wrapRef.current;
      const mm = mmRef.current;
      const view = viewRef.current;
      if (!wrap || !mm || !view) return;
      const wr = wrap.getBoundingClientRect();
      const mr = mm.getBoundingClientRect();
      if (wr.height <= 0 || mr.height <= 0) return;
      const top = Math.min(Math.max(0, -wr.top), wr.height);
      const bottom = Math.min(
        Math.max(0, window.innerHeight - wr.top),
        wr.height,
      );
      view.style.top = `${(top / wr.height) * mr.height}px`;
      view.style.height = `${((bottom - top) / wr.height) * mr.height}px`;
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const wrap = wrapRef.current;
    const ro = wrap ? new ResizeObserver(update) : null;
    if (ro && wrap) ro.observe(wrap);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      ro?.disconnect();
    };
  }, [wide, mmOpen]);

  /* Click / drag the minimap → scroll the plan to that spot. */
  useEffect(() => {
    if (!wide || !mmOpen) return;
    const mm = mmRef.current;
    if (!mm) return;
    let dragging = false;
    const jump = (clientY: number) => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const mr = mm.getBoundingClientRect();
      const wr = wrap.getBoundingClientRect();
      if (mr.height <= 0 || wr.height <= 0) return;
      const f = Math.min(1, Math.max(0, (clientY - mr.top) / mr.height));
      const target =
        wr.top + window.scrollY + f * wr.height - window.innerHeight / 2;
      window.scrollTo({ top: Math.max(0, target) });
    };
    const onDown = (e: MouseEvent) => {
      dragging = true;
      e.preventDefault();
      jump(e.clientY);
    };
    const onMove = (e: MouseEvent) => {
      if (dragging) jump(e.clientY);
    };
    const onUp = () => {
      dragging = false;
    };
    mm.addEventListener("mousedown", onDown);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      mm.removeEventListener("mousedown", onDown);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [wide, mmOpen]);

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
        /* block native page pan / pinch while our pinch runs */
        e.preventDefault();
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
        /* refs step synchronously — a gesture handler must never read a
           stale zoom/pan (effects run a frame later). */
        zoomRef.current = next;
        setZoom(next);
        const clamped = clampPan(
          { x: mx - pinch.ax * s, y: my - pinch.ay * s },
          next,
        );
        panRef.current = clamped;
        setPan(clamped);
        return;
      }
      if (e.touches.length !== 1) return;
      const t = e.touches[0];

      /* zoomed → one-finger pan */
      let drag = dragRef.current;
      if (!drag && zoomRef.current > 1) {
        /* a finger that never got its own touchstart (left over after a
           pinch) — seed the drag from here so panning never does nothing */
        drag = {
          x: t.clientX,
          y: t.clientY,
          px: panRef.current.x,
          py: panRef.current.y,
        };
        dragRef.current = drag;
        return;
      }
      if (drag) {
        e.preventDefault();
        movedRef.current += Math.hypot(t.clientX - drag.x, t.clientY - drag.y);
        const desired = {
          x: drag.px + (t.clientX - drag.x),
          y: drag.py + (t.clientY - drag.y),
        };
        const clamped = clampPan(desired, zoomRef.current);
        /* the plan hit its vertical edge → hand the leftover drag to the
           page scroll (instant — the doc uses smooth scrolling), so the
           card's top / bottom can always be dragged into view. Only the
           per-event overflow counts and the baseline is rebased onto the
           edge, so the page follows at half finger speed instead of
           compounding every frame; reversing gives the plan back first. */
        const overflow = desired.y - clamped.y;
        if (overflow !== 0) {
          window.scrollBy({ top: -overflow * 0.5, behavior: "instant" });
          drag.py -= overflow;
        }
        panRef.current = clamped;
        setPan(clamped);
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
      /* a pinch that ends with one finger still down → that finger takes
         over panning immediately (it never received a touchstart) */
      if (e.touches.length === 1 && zoomRef.current > 1) {
        const t = e.touches[0];
        dragRef.current = {
          x: t.clientX,
          y: t.clientY,
          px: panRef.current.x,
          py: panRef.current.y,
        };
      }
      /* back at fit → snap the pan home */
      if (e.touches.length === 0 && zoomRef.current <= 1) {
        panRef.current = { x: 0, y: 0 };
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
      {/* VS Code-style minimap (large screens): thumbnail of the whole plan
          with a viewfinder over the visible slice; click / drag to jump. */}
      {wide && (
        <div className="sticky top-4 z-20 h-0">
          {mmOpen ? (
            <div
              ref={mmRef}
              data-mm
              className="absolute right-0 top-0 w-[148px] cursor-pointer touch-none select-none overflow-hidden rounded-lg border border-slate-300 bg-white/95 shadow-lg"
              style={{ height: natW > 0 ? (natH / natW) * MM_W : 0 }}
            >
              <div
                className={CANVAS_CLASS}
                aria-hidden
                inert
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
                    transform: `scale(${natW > 0 ? MM_W / natW : 0})`,
                    transformOrigin: "top left",
                    pointerEvents: "none",
                  } as CSSProperties
                }
              >
                <PlanBody ctx={ctx} />
              </div>
              <div
                ref={viewRef}
                className="pointer-events-none absolute left-0 top-0 w-full rounded-[3px] border-2 border-blue-500 bg-blue-400/10"
              />
              <button
                type="button"
                aria-label="Close minimap"
                title="Close minimap"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setMinimap(false);
                }}
                className="absolute right-1 top-1 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-slate-300 bg-white/95 text-[12px] leading-none text-slate-500 shadow-sm hover:text-slate-900"
              >
                ×
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setMinimap(true)}
              title="Show minimap"
              className="absolute right-0 top-0 inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white/95 px-2 py-1 text-[11px] font-semibold text-slate-600 shadow-sm hover:text-slate-900"
            >
              Map
            </button>
          )}
        </div>
      )}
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
