import Link from "next/link";
import Image from "next/image";
import type { EventDoc } from "@/lib/types";

/* Festival-poster ticket pattern: full-bleed cover under an ink scrim,
   dashed "ticket perforation" divider, index numeral, paper-on-ink type.
   Photos are openly licensed via Wikimedia Commons; see
   public/events/ATTRIBUTION.md. */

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

export function EventList({
  items,
}: {
  items: { ev: EventDoc; free: number; total: number; minPrice: number }[];
}) {
  return (
    <section
      id="events"
      className="relative overflow-hidden py-16 sm:py-24"
      style={{
        background:
          "radial-gradient(118% 55% at 50% 30%, rgba(190,124,108,0.52) 0%, rgba(190,124,108,0.22) 36%, rgba(190,124,108,0) 68%)," +
          "radial-gradient(90% 45% at 50% 108%, rgba(60,55,53,0.22) 0%, rgba(60,55,53,0) 60%)," +
          "linear-gradient(180deg, #ece6d7 0%, #e9e0d0 100%)",
      }}
    >
      {/* faint paper grain */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.05] mix-blend-multiply"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)'/></svg>\")",
          backgroundSize: "180px 180px",
        }}
      />

      <div className="relative mx-auto text-center">
        <h2 className="text-[clamp(2.75rem,8.5vw,10rem)] leading-[1.05] tracking-[-0.01em] uppercase">
          Secure Your Passage
        </h2>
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
            {items.map(({ ev, free, total, minPrice }, i) => {
              const cover = COVERS[ev.code];
              return (
                <li key={ev.id}>
                  <Link
                    href={`/events/${ev.id}`}
                    className="group relative block h-[72vh] min-h-[500px] overflow-hidden border border-ink/25 transition-[border-color,transform] duration-fast hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper "
                  >
                    {cover ? (
                      <Image
                        src={cover.src}
                        alt={cover.alt}
                        fill
                        priority={i === 0}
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
                          {String(i + 1).padStart(2, "0")}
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
                  </Link>
                </li>
              );
            })}
          </ul>
         
        </>
      )}
    </section>
  );
}
