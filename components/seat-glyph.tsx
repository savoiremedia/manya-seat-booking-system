import type { SVGProps } from "react";

/* The theatre-seat glyph, shared by the public booking map and the admin
   seat chart. Four paths on a 512 viewBox; fill/stroke come from the caller
   (public uses theme utilities, admin uses its own hexes). The backrest
   window is a transparent hole — callers set the price text fill to match
   whatever shows through. */

export function SeatGlyphPaths(props: SVGProps<SVGGElement>) {
  return (
    <g {...props}>
      <path d="M186 0h140c25 0 46 21 46 46v23c0 13-10 24-23 24H163c-13 0-24-11-24-24V46c0-25 21-46 47-46Z" />
      <path d="M184 83h27v47h-27zM301 83h27v47h-27z" />
      <path
        fillRule="evenodd"
        d="M202 116h108c53 0 94 29 97 74l12 206h-51l-12-189c-2-26-23-44-48-44H204c-25 0-46 18-48 44l-13 189H92l12-206c3-45 44-74 98-74Zm2 70h104c13 0 23 10 23 23l13 187H168l13-187c1-13 10-23 23-23Z"
      />
      <path d="M81 419h350c19 0 34 15 34 34 0 33-25 59-58 59H105c-33 0-59-26-59-59 0-19 16-34 35-34Z" />
    </g>
  );
}

/** Price set in the backrest window — sized/condensed to fit the opening. */
export function SeatPrice({ price }: { price: number }) {
  const txt = shortPrice(price);

  const fit = txt.length >= 5 ? 134 : undefined;
  return (
    <text
      x={259}
      y={465}
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={65}
      fontWeight={700}
      fill="white"
      textLength={fit}
      lengthAdjust={fit ? "spacingAndGlyphs" : undefined}
    >
      {txt}
    </text>
  );
}

export function rupee(n: number) {
  return "₹" + n.toLocaleString("en-IN");
}

/** Compact seat price: ₹870 · ₹1k · ₹1.4k */
export function shortPrice(n: number) {
  if (n < 1000) return `₹${n}`;
  const k = n / 1000;
  return `₹${k % 1 === 0 ? k : k.toFixed(1)}k`;
}
