import type { SVGProps } from "react";

/* The exhibition stall/table glyph — an isometric booth:
 *   back wall panel (stall number) + a 3-D table top with the price
 *   printed on the cloth.
 *
 * Colour coding (per the exhibition brief):
 *   Blue   = available
 *   Green  = already booked
 *   White  = waiting (payment under review)
 */

export type StallGlyphState = "available" | "pending" | "booked";

export interface StallGlyphPalette {
  wall: string;
  wallEdge: string;
  wallInk: string;
  top: string;
  topEdge: string;
  side: string;
  sideDark: string;
  cloth: string;
  ink: string;
  badge: string;
  badgeInk: string;
}

export const STALL_PALETTE: Record<StallGlyphState, StallGlyphPalette> = {
  available: {
    wall: "#eff6ff",
    wallEdge: "#bfdbfe",
    wallInk: "#1e3a8a",
    top: "#dbeafe",
    topEdge: "#60a5fa",
    side: "#93c5fd",
    sideDark: "#bfdbfe",
    cloth: "#f8fbff",
    ink: "#1d4ed8",
    badge: "#2563eb",
    badgeInk: "#ffffff",
  },
  pending: {
    wall: "#f8fafc",
    wallEdge: "#e2e8f0",
    wallInk: "#475569",
    top: "#ffffff",
    topEdge: "#94a3b8",
    side: "#e2e8f0",
    sideDark: "#cbd5e1",
    cloth: "#ffffff",
    ink: "#475569",
    badge: "#64748b",
    badgeInk: "#ffffff",
  },
  booked: {
    wall: "#f0fdf4",
    wallEdge: "#bbf7d0",
    wallInk: "#14532d",
    top: "#dcfce7",
    topEdge: "#22c55e",
    side: "#86efac",
    sideDark: "#bbf7d0",
    cloth: "#f7fff9",
    ink: "#15803d",
    badge: "#16a34a",
    badgeInk: "#ffffff",
  },
};

export const STALL_STATE_LABEL: Record<StallGlyphState, string> = {
  available: "Available",
  pending: "Waiting",
  booked: "Booked",
};

/** Geometry only — re-usable when the caller wants to draw its own chrome. */
export function StallGlyphPaths(props: SVGProps<SVGGElement>) {
  return (
    <g {...props}>
      {/* back wall of the booth */}
      <path d="M82 22h156l22 46H60z" />
      {/* table thickness (left + right faces) */}
      <path d="M56 126 160 160v18L56 144z" />
      <path d="M264 126 160 160v18l104-52z" />
      {/* table top */}
      <path d="M160 92 264 126 160 160 56 126z" />
    </g>
  );
}

function rupees(n: number) {
  return "₹" + n.toLocaleString("en-IN");
}

/**
 * A single exhibition stall drawn as an isometric booth.
 * `code` is the stall number (T1…), `price` is the display price.
 */
export function StallGlyph({
  state = "available",
  code,
  label,
  price,
  selected = false,
  className,
}: {
  state?: StallGlyphState;
  code: string;
  label?: string;
  price: number;
  selected?: boolean;
  className?: string;
}) {
  const p = STALL_PALETTE[state];
  const title = label ?? `Table ${code.replace(/\D/g, "")}`;

  return (
    <svg
      viewBox="0 0 320 190"
      role="img"
      aria-label={`${title}, ${rupees(price)}, ${STALL_STATE_LABEL[state]}`}
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={`stall-wall-${state}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.wall} />
          <stop offset="100%" stopColor={p.wallEdge} />
        </linearGradient>
        <linearGradient id={`stall-top-${state}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={p.cloth} />
          <stop offset="100%" stopColor={p.top} />
        </linearGradient>
      </defs>

      {/* selection halo */}
      {selected && (
        <ellipse
          cx="160"
          cy="170"
          rx="128"
          ry="14"
          fill="#e0e7ff"
          opacity="0.9"
        />
      )}

      {/* booth back wall */}
      <path
        d="M82 22h156l22 46H60z"
        fill={`url(#stall-wall-${state})`}
        stroke={p.wallEdge}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <text
        x="160"
        y="50"
        textAnchor="middle"
        fontSize="24"
        fontWeight="700"
        fill={p.wallInk}
        letterSpacing="1"
      >
        {code}
      </text>
      <text
        x="160"
        y="63"
        textAnchor="middle"
        fontSize="9"
        fontWeight="600"
        fill={p.wallInk}
        opacity="0.65"
        letterSpacing="2"
      >
        STALL
      </text>

      {/* table body */}
      <path
        d="M56 126 160 160v18L56 144z"
        fill={p.side}
        stroke={p.topEdge}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M264 126 160 160v18l104-52z"
        fill={p.sideDark}
        stroke={p.topEdge}
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* table top + cloth */}
      <path
        d="M160 92 264 126 160 160 56 126z"
        fill={`url(#stall-top-${state})`}
        stroke={p.topEdge}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />

      {/* price printed on the table */}
      <text
        x="160"
        y="127"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="26"
        fontWeight="800"
        fill={p.ink}
      >
        {rupees(price)}
      </text>

      {/* status badge */}
      <g>
        <rect
          x="118"
          y="4"
          width="84"
          height="20"
          rx="10"
          fill={p.badge}
        />
        <text
          x="160"
          y="18"
          textAnchor="middle"
          fontSize="10"
          fontWeight="700"
          fill={p.badgeInk}
          letterSpacing="1"
        >
          {selected ? "SELECTED" : STALL_STATE_LABEL[state].toUpperCase()}
        </text>
      </g>
    </svg>
  );
}
