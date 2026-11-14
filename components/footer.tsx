"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  MotionConfig,
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";

/* Footer in the festival-poster language: warm rose-to-umber gradient,
   centered Anton wordmark, info columns, hairline + small print.

   Motion:
   - the wordmark types out once when the footer scrolls into view, with a
     blinking caret that fades after the last character;
   - a soft light sweep passes across the finished wordmark;
   - the info columns and the bottom line rise in, staggered, once.
   Full heading text stays in the DOM (aria-label + no-JS fallback). */

const WORDMARK = "Event by Manya";

/** Rises/fades a block in across a sub-range of the footer's scroll
    progress — scrubbed, so it reverses when scrolling back up. */
function Reveal({
  progress,
  range,
  rise = 14,
  reduce,
  className,
  children,
}: {
  progress: ReturnType<typeof useSpring>;
  range: [number, number];
  rise?: number;
  reduce: boolean | null;
  className?: string;
  children: React.ReactNode;
}) {
  const opacity = useTransform(progress, range, [0, 1]);
  const y = useTransform(progress, range, [rise, 0]);
  return (
    <motion.div
      className={className}
      style={reduce ? undefined : { opacity, y }}
    >
      {children}
    </motion.div>
  );
}

function TypedWordmark() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLHeadingElement | null>(null);
  // one-way trigger: start typing the first time the heading is 60% visible
  const inView = useInView(ref, { once: true, amount: 0.6 });

  // SSR / no-JS render the full text; JS resets and types it out
  const [count, setCount] = useState(WORDMARK.length);
  const [done, setDone] = useState(reduce ?? false);
  const [caretGone, setCaretGone] = useState(reduce ?? false);

  useEffect(() => {
    if (reduce) return;
    setCount(0);
    setDone(false);
    setCaretGone(false);
  }, [reduce]);

  useEffect(() => {
    if (reduce || !inView) return;
    let timer: ReturnType<typeof setTimeout>;
    let i = 0;
    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      i += 1;
      setCount(i);
      if (i < WORDMARK.length) {
        // jittered cadence so it reads as hand-typed
        timer = setTimeout(tick, 65 + Math.random() * 55);
      } else {
        setDone(true);
        timer = setTimeout(() => setCaretGone(true), 1400);
      }
    };
    timer = setTimeout(tick, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [inView, reduce]);

  return (
    <h1
      ref={ref}
      aria-label={WORDMARK}
      className="relative text-center font-heading text-[clamp(4rem,8vw,7rem)] uppercase leading-none tracking-[-0.01em]"
    >
      {/* typed characters */}
      <span aria-hidden className="inline-block">
        {WORDMARK.slice(0, count)}
        {!caretGone && (
          <motion.span
            aria-hidden
            className="ml-[0.06em] inline-block h-[0.82em] w-[0.07em] translate-y-[0.08em] bg-paper"
            animate={done ? { opacity: 0 } : { opacity: [1, 0] }}
            transition={
              done
                ? { duration: 0.45, ease: "easeOut" }
                : { duration: 0.55, repeat: Infinity, repeatType: "mirror", ease: "linear" }
            }
          />
        )}
      </span>

      {/* light sweep across the finished wordmark */}
      <motion.span
        aria-hidden
        className="pointer-events-none absolute inset-0 select-none"
        style={{
          backgroundImage:
            "linear-gradient(100deg, transparent 42%, rgba(255,255,255,0.65) 50%, transparent 58%)",
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          color: "transparent",
          backgroundSize: "240% 100%",
          backgroundRepeat: "no-repeat",
        }}
        initial={{ opacity: 0 }}
        animate={
          done
            ? { opacity: [0, 1, 1, 0], backgroundPosition: ["0% 0%", "0% 0%", "100% 0%", "100% 0%"] }
            : { opacity: 0 }
        }
        transition={done ? { duration: 1.4, times: [0, 0.08, 0.85, 1], ease: "easeInOut" } : { duration: 0.1 }}
      >
        {WORDMARK}
      </motion.span>
    </h1>
  );
}

const columnReveal = null;

export function Footer() {
  const reduce = useReducedMotion();
  const contentRef = useRef<HTMLDivElement | null>(null);

  // 0 = footer top enters the viewport, 1 = page scrolled fully to the end —
  // so the reveal always completes at max scroll and reverses on the way up.
  const { scrollYProgress } = useScroll({
    target: contentRef,
    offset: ["start end", "end end"],
  });
  const smooth = useSpring(scrollYProgress, { stiffness: 70, damping: 20 });

  return (
    <MotionConfig reducedMotion="user">
      <footer
        className="relative mt-auto overflow-hidden text-paper"
        style={{
          background:
            "linear-gradient(180deg, #d9b094 0%, #c08a76 20%, #8a6557 42%, #56483f 68%, #352f2b 100%)",
        }}
      >
        <div ref={contentRef} className="relative mx-auto w-full max-w-7xl px-5 pb-8 pt-10 sm:px-8 ">
          <TypedWordmark />

          <div className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
            <Reveal progress={smooth} range={[0.15, 0.5]} reduce={reduce}>
              <p className="label-mono text-paper/60">Contact</p>
              <ul className="mt-3 flex flex-col gap-2 text-sm">
                <li>
                  <Link
                    className="transition-colors duration-fast hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper"
                    href="mailto:hello@eventbooking.in"
                  >
                    hello@eventbooking.in
                  </Link>
                </li>
                <li>
                  <Link
                    className="transition-colors duration-fast hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper"
                    href="tel:+919812345678"
                  >
                    +91 98123 45678
                  </Link>
                </li>
                <li className="text-paper/85">Gurugram · Mumbai, IN</li>
              </ul>
            </Reveal>

            <Reveal progress={smooth} range={[0.3, 0.65]} reduce={reduce}>
              <nav aria-label="Footer">
              <p className="label-mono text-paper/60">Explore</p>
              <ul className="mt-3 flex flex-col gap-2 text-sm">
                <li>
                  <Link
                    className="transition-colors duration-fast hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper"
                    href="/#events"
                  >
                    Now booking
                  </Link>
                </li>
                <li>
                  <Link
                    className="transition-colors duration-fast hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper"
                    href="/lookup"
                  >
                    My booking
                  </Link>
                </li>
              </ul>
              </nav>
            </Reveal>

            <Reveal progress={smooth} range={[0.45, 0.8]} reduce={reduce}>
              <p className="label-mono text-paper/60">The fine print</p>
              <ul className="mt-3 flex flex-col gap-2 text-sm text-paper/85">
                <li>Pay by UPI QR — no card details.</li>
                <li>Seats are held for 15 minutes.</li>
                <li>Every booking is verified by a person, then receipted.</li>
              </ul>
            </Reveal>
          </div>

          <Reveal
            progress={smooth}
            range={[0.6, 0.95]}
            rise={10}
            reduce={reduce}
            className="mt-14 border-t border-paper/25 pt-5"
          >
            <p className="label-mono text-center text-paper/70">
              © 2026 Event By Manya · Developed by{" "}
              <Link
                href="https://www.savoiremedia.com"
                className="hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper font-black"
              >
                Savoire Media
              </Link>
            </p>
          </Reveal>
        </div>
      </footer>
    </MotionConfig>
  );
}
