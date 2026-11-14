"use client";

import { useRef } from "react";
import Link from "next/link";
import {
  MotionConfig,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { Navbar } from "../navbar";

const BACKDROP =
  "radial-gradient(70% 42% at 50% 20%, rgba(255,241,183,0.95), rgba(255,241,183,0) 70%), linear-gradient(180deg, #f6d373 0%, #f0ab4f 32%, #e0803c 55%, #a4542b 74%, #57443a 89%, #3c3735 100%)";

const DATES = [
  { ev: "Jazz Under the Dome", date: "12 Dec 2026" },
  { ev: "Founders Summit 2027", date: "09 Jan 2027" },
];

const COPY =
  "Choose a seat, pay the exact amount by QR, upload the screenshot. Our team verifies it, your seat turns green, and a receipt reaches your mail.";

export function Hero() {
  const reduce = useReducedMotion();
  const heroRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const headingSize = useTransform(
    scrollYProgress,
    (p) => `clamp(2.75rem, ${(8.5 - 4.5 * p).toFixed(3)}vw, 10rem)`,
  );
  const dateGapX = useTransform(scrollYProgress, [0, 1], ["4rem", "9rem"]);
  const dateGapY = useTransform(scrollYProgress, [0, 1], ["1.5rem", "3.5rem"]);
  const pullX = useSpring(useMotionValue(0), { stiffness: 180, damping: 14 });
  const pullY = useSpring(useMotionValue(0), { stiffness: 180, damping: 14 });
  const lean = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    pullX.set(
      Math.max(-6, Math.min(6, (e.clientX - r.left - r.width / 2) * 0.18)),
    );
    pullY.set(
      Math.max(-4, Math.min(4, (e.clientY - r.top - r.height / 2) * 0.18)),
    );
  };
  const settle = () => {
    pullX.set(0);
    pullY.set(0);
  };

  const words = COPY.split(" ");

  return (
    <MotionConfig reducedMotion="user">
      <section ref={heroRef} style={{ backgroundImage: BACKDROP }}>
        <header className="mb-24">
          <div className=" absolute w-full top-0 z-40 ">
            <Navbar />
          </div>
        </header>
        <div className="relative flex md:min-h-screen flex-col justify-between overflow-hidden px-5 pt-12 pb-14 sm:px-8">
          <div className="mx-auto w-full max-w-7xl lg:space-y-10 flex flex-col justify-center items-center">
            <motion.h1
              className="mt-6 sm:text-center text-[clamp(4rem,8.5vw,10rem)] leading-[0.92] tracking-[-0.02em] text-ink uppercase"
              style={reduce ? undefined : { fontSize: headingSize }}
            >
              Every seat priced
              <br />
              on its own.
            </motion.h1>

            <motion.div
              className="mt-10 flex max-w-3xl flex-wrap gap-x-16 gap-y-6"
              style={
                reduce ? undefined : { columnGap: dateGapX, rowGap: dateGapY }
              }
            >
              {DATES.map((d) => (
                <div key={d.ev}>
                  <p className="label-mono font-medium text-ink2">{d.ev}</p>
                  <p className="font-heading mt-1 text-2xl tracking-tight text-ink uppercase sm:text-3xl">
                    {d.date}
                  </p>
                </div>
              ))}
            </motion.div>

            <motion.p
              className="max-w-xl lg:max-w-4xl lg:text-center mt-14 text-[18px] text-balance sm:text-lg leading-relaxed text-paper md:text-xl"
              initial="light"
              whileInView="full"
              viewport={{ once: true, amount: 0.5 }}
              variants={{
                light: { transition: { staggerChildren: 0.035 } },
                full: { transition: { staggerChildren: 0.035 } },
              }}
            >
              {words.map((w, i) => (
                <motion.span
                  key={i}
                  className="inline-block"
                  variants={{
                    light: { opacity: 0.18, filter: "blur(3px)", y: 5 },
                    full: {
                      opacity: 1,
                      filter: "blur(0px)",
                      y: 0,
                      transition: { duration: 0.45, ease: "easeOut" },
                    },
                  }}
                >
                  {i < words.length - 1 ? `${w}\u00A0` : w}
                </motion.span>
              ))}
            </motion.p>

            <motion.div
              className="mt-10 inline-block"
              initial={{ opacity: 0, y: 16, scale: 0.97 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.6 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              style={reduce ? undefined : { x: pullX, y: pullY }}
              onMouseMove={lean}
              onMouseLeave={settle}
            >
              <Link
                href="#events"
                className="text-lg tracking-wide rounded-full px-10 py-4 text-paper transition-all duration-fast bg-stamp hover:bg-ink active:translate-y-px"
              >
                See the events
              </Link>
            </motion.div>
          </div>
        </div>
      </section>
    </MotionConfig>
  );
}
