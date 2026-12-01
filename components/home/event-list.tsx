import Link from "next/link";
import Image from "next/image";
import { Calendar, MapPin, Navigation, Ticket } from "lucide-react";
import type { EventDoc } from "@/lib/types";

const COVERS: Record<
  string,
  { src: string; alt: string; directionUrl: string }
> = {
  KE: {
    src: "/events/event-1.webp",
    alt: "Kalyan Exhibition venue",
    directionUrl:
      "https://www.google.com/maps/dir//MAX+TURF,+KD+PARK,+Jhulelal+Chowk+Rd,+Godrej+Hill,+Khadakpada,+Kalyan,+Maharashtra+421301/@19.1898051,73.2233728,14z/data=!4m8!4m7!1m0!1m5!1m1!1s0x3be797007d7fab89:0x184d166bd93dae73!2m2!1d73.1447902!2d19.2623739?hl=en_GB&entry=ttu&g_ep=EgoyMDI2MTEyMy4wIKXMDSoASAFQAw%3D%3D",
  },
  RA: {
    src: "/events/event-2.webp",
    alt: "Regency Antillia Exhibition venue",
    directionUrl:
      "https://www.google.com/maps/dir//Regency+Antilia,+near+Century+Rayon+Club,+Shahad,+Ulhasnagar,+Maharashtra+421103/@19.1898051,73.2233728,14z/data=!4m8!4m7!1m0!1m5!1m1!1s0x3be7941d6d77edc3:0xef7362e1ba77782d!2m2!1d73.1715702!2d19.2471771?entry=ttu&g_ep=EgoyMDI2MTEyMy4wIKXMDSoASAFQAw%3D%3D",
  },
};

function EventCard({
  ev,
  free,
  total,
  minPrice,
  cover,
}: {
  ev: EventDoc;
  free: number;
  total: number;
  minPrice: number;
  cover?: { src: string; alt: string; directionUrl: string };
}) {
  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-all hover:border-slate-300 hover:shadow-md">
      {/* Cover image */}
      <div className="relative h-48 sm:h-64 w-full bg-slate-100">
        {cover ? (
          <Image
            src={cover.src}
            alt={cover.alt}
            fill
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-200 text-slate-400">
            <Ticket className="size-12" />
          </div>
        )}
        <div className="absolute top-3 left-3 sm:top-4 sm:left-4 rounded-full bg-white/95 px-2.5 py-0.5 sm:px-3 sm:py-1 text-[11px] sm:text-xs font-semibold text-slate-800 shadow-xs backdrop-blur-xs">
          {ev.code}
        </div>
        <div className="absolute top-3 right-3 sm:top-4 sm:right-4 rounded-full bg-emerald-50 px-2.5 py-0.5 sm:px-3 sm:py-1 text-[11px] sm:text-xs font-semibold text-emerald-700 border border-emerald-200 shadow-xs">
          {free > 0 ? `${free} of ${total} tables available` : "Sold Out"}
        </div>
      </div>

      {/* Card Content */}
      <div className="flex flex-1 flex-col justify-between p-4 sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs font-medium text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Calendar className="size-3.5 shrink-0" />
              <span>
                {ev.date} · {ev.time}
              </span>
            </span>
            <span className="hidden sm:inline">•</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5 shrink-0" />
              <span>
                {ev.venue}, {ev.city}
              </span>
            </span>
          </div>

          <h3 className="mt-2.5 sm:mt-3 text-lg sm:text-2xl font-bold tracking-tight text-slate-900">
            {ev.name}
          </h3>

          <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-slate-600 line-clamp-2 leading-relaxed">
            {ev.tagline}
          </p>
        </div>

        {/* Pricing & CTA */}
        <div className="mt-5 sm:mt-6 border-t border-slate-100 pt-3.5 sm:pt-4">
          <div className="flex items-baseline justify-between">
            <p className="text-[11px] sm:text-xs text-slate-500 font-medium">
              Starting from
            </p>
            <p className="text-xl sm:text-2xl font-bold text-slate-900">
              ₹{minPrice.toLocaleString("en-IN")}
            </p>
          </div>

          <div className="mt-3.5 flex flex-col gap-2 sm:flex-row">
            <a
              href={cover?.directionUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Get directions to ${ev.venue}, ${ev.city}`}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 shadow-xs transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <Navigation className="size-4 shrink-0" />
              Get directions
            </a>

            <Link
              href={`/events/${ev.id}`}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              Book Stall
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export function EventList({
  items,
}: {
  items: { ev: EventDoc; free: number; total: number; minPrice: number }[];
}) {
  return (
    <section id="events" className="py-12 sm:py-20 bg-slate-50">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-4 border-b border-slate-200 pb-4 sm:pb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              On Sale Now
            </p>
            <h2 className="mt-1 text-xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Upcoming Events
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-500">
            Select an event to book your exhibition stall
          </p>
        </div>

        {items.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Ticket className="mx-auto size-10 text-slate-400" />
            <h3 className="mt-3 text-lg font-semibold text-slate-900">
              No events scheduled right now
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              New dates and venues will appear here as soon as tickets open.
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-8 md:grid-cols-2">
            {items.map((item) => (
              <EventCard
                key={item.ev.id}
                ev={item.ev}
                free={item.free}
                total={item.total}
                minPrice={item.minPrice}
                cover={COVERS[item.ev.code]}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
