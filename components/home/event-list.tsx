"use client";

import { useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import type { EventDoc } from "@/lib/types";


const COVERS: Record<string, { src: string; alt: string }> = {
  JZ: {
    src: "/events/jazz-under-the-dome.jpg",
    alt: "Jazz band performing on an outdoor stage at night in front of a crowd and illuminated historic buildings",
  },
  FS: {
    src: "/events/founders-summit.jpg",
    alt: "Keynote speaker mid-talk on a conference stage at a tech summit",
  },
};

const GLASS = {
  background:
    "linear-gradient(105deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.14) 45%, rgba(255,255,255,0.32) 100%)",
  backdropFilter: "blur(8px) saturate(1.5)",
  WebkitBackdropFilter: "blur(8px) saturate(1.5)",
} as const;

function EventCard({
  ev,
  free,
  total,
  minPrice,
  cover,
  index,
}: {
  ev: EventDoc;
  free: number;
  total: number;
  minPrice: number;
  cover?: { src: string; alt: string };
  index: number;
}) {
  const reduce = useReducedMotion();
  const liRef = useRef<HTMLLIElement | null>(null);

  // Shutters start opening when the card top reaches the middle of the
  // viewport and finish near the top — later and slower than before.
  const { scrollYProgress } = useScroll({
    target: liRef,
    offset: ["start 0.5", "start 0.15"],
  });
  // spring-smoothed so the width glides even on fast wheel flicks
  const smooth = useSpring(scrollYProgress, { stiffness: 55, damping: 18 });
  const leftW = useTransform(smooth, [0, 0.85], ["50%", "0%"]);
  const rightW = useTransform(smooth, [0.1, 1], ["50%", "0%"]);

  return (
    <li ref={liRef}>
      <Link
        href={`/events/${ev.id}`}
        className="group relative block h-[72vh] min-h-[500px] overflow-hidden duration-fast  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
      >
        {cover ? (
          <Image
            src={cover.src}
            alt={cover.alt}
            fill
            priority={index === 0}
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-cover object-[center_20%] transition-all duration-300  group-hover:scale-[1.04] motion-reduce:transform-none"
          />
        ) : (
          <div aria-hidden className="absolute inset-0 bg-ink" />
        )}
        {/* ink scrim for type legibility */}
        <div
          aria-hidden
          className="absolute inset-0 bg-linear-to-t from-ink/95 via-ink/35 to-ink/5 transition-opacity duration-300 group-hover:from-ink"
        />
        {/* vertical ticket stub edge label */}
        <span
          aria-hidden
          className="label-mono absolute right-5 top-6 hidden text-paper/60 [writing-mode:vertical-rl] xl:block"
        >
          ADMIT ONE — {ev.code}
        </span>

        <div className="absolute inset-0 flex flex-col justify-between p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <span
              aria-hidden
              className="font-heading text-6xl leading-none text-paper/25 transition-colors duration-slow group-hover:text-paper/40 sm:text-7xl xl:mr-16"
            >
              {String(index + 1).padStart(2, "0")}
            </span>
          </div>

          <div>
            <p className="label-mono text-paper/75">
              {ev.date} · {ev.venue}, {ev.city}
            </p>
            <h3 className="mt-2 font-heading text-[clamp(2.25rem,4.6vw,4rem)] uppercase leading-[0.95] tracking-[-0.02em] text-paper">
              {ev.name}
            </h3>
            <p className="mt-3 max-w-md text-sm text-paper/85 sm:text-base">
              {ev.tagline}
            </p>

            {/* ticket perforation */}
            <div className="mt-5 flex items-end justify-between gap-4 border-t border-dashed border-paper/40 pt-4">
              <div>
                <p className="label-mono text-paper/60">From</p>
                <p className="tabular mt-1 font-heading text-2xl text-paper sm:text-3xl">
                  ₹{minPrice.toLocaleString("en-IN")}
                </p>
                <p className="label-mono tabular mt-1 text-paper/75">
                  {free}/{total} seats free · {ev.time}
                </p>
              </div>
              <span
                aria-hidden
                className="label-mono rounded-full shrink-0 border border-paper/50 px-4 py-2.5 text-paper transition-all duration-fast group-hover:border-paper group-hover:bg-paper group-hover:text-ink"
              >
                Book Your Seat
              </span>
            </div>
          </div>
        </div>

        {!reduce && (
          <>
            <motion.div
              aria-hidden
              className="pointer-events-none absolute inset-y-0 left-0 z-10  border-r border-white/40"
              style={{ ...GLASS, width: leftW }}
            />
            <motion.div
              aria-hidden
              className="pointer-events-none absolute inset-y-0 right-0 z-10  border-l border-white/40"
              style={{ ...GLASS, width: rightW }}
            />
          </>
        )}
      </Link>
    </li>
  );
}

export function EventList({
  items,
}: {
  items: { ev: EventDoc; free: number; total: number; minPrice: number }[];
}) {
  const reduce = useReducedMotion();
  const sectionRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress: domeProgress } = useScroll({
    target: sectionRef,
    offset: ["start 0.65", "start 0"],
  });

  const { scrollYProgress: pastProgress } = useScroll({
    target: sectionRef,
    offset: ["start 0.5", "end start"],
  });

  // pronounced dome → flat; the number inside the string interpolates
  const domeRadius = useTransform(domeProgress, [0, 1], ["50% 220px", "50% 0px"]);
  // same treatment as the hero h1: only the vw term scrubs (8.5 → 4)
  const headingSize = useTransform(pastProgress, (p) =>
    `clamp(2.75rem, ${(8.5 - 4.5 * p).toFixed(3)}vw, 10rem)`,
  );

  return (
    <div style={{ background: "#3c3735" }}>
        {/* dome backdrop: continues the hero's ink so the arc corners read as
            the light dome rising over the dark poster, not cut-out notches */}
        <motion.section
          ref={sectionRef}
          id="events"
          className="relative overflow-hidden py-16 sm:py-24"
          style={{
            background:
              "radial-gradient(118% 55% at 50% 30%, rgba(190,124,108,0.52) 0%, rgba(190,124,108,0.22) 36%, rgba(190,124,108,0) 68%)," +
              "linear-gradient(180deg, #ece6d7 0%, #e9dcc6 45%, #e2c9ac 72%, #d9b094 100%)",
            borderTopLeftRadius: reduce ? "50% 220px" : domeRadius,
            borderTopRightRadius: reduce ? "50% 220px" : domeRadius,
          }}
        >
        

          <div className="relative mx-auto text-center">
            <motion.h1
              className="text-[clamp(2.75rem,8.5vw,10rem)] leading-[1.05] tracking-[-0.01em] uppercase"
              style={reduce ? undefined : { fontSize: headingSize }}
            >
              Secure Your Passage
            </motion.h1>
          </div>

          {items.length === 0 ? (
            <div className="relative mt-12 border-y border-ink px-6 py-16 text-center">
              <p className="font-heading text-2xl">No events on sale right now.</p>
              <p className="mt-2 text-ink2">
                New dates get posted here the moment they open.
              </p>
            </div>
          ) : (
            <>
              <ul className="relative mt-12 grid gap-6 md:grid-cols-2 lg:gap-8">
                {items.map(({ ev, free, total, minPrice }, i) => (
                  <EventCard
                    key={ev.id}
                    ev={ev}
                    free={free}
                    total={total}
                    minPrice={minPrice}
                    cover={COVERS[ev.code]}
                    index={i}
                  />
                ))}
              </ul>
            </>
          )}
        </motion.section>
      </div>
  );
}
