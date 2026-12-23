import type { EventDoc } from "@/lib/types";

/** Event header card — date / time / venue chips, name, tagline. */
export function EventHeader({ ev }: { ev: EventDoc }) {
  return (
    <div className="mt-4 rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-xs sm:mt-5 sm:px-8 sm:py-7">
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {[ev.date, ev.time, `${ev.venue}, ${ev.city}`].map((t) => (
          <span
            key={t}
            className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 sm:text-xs"
          >
            {t}
          </span>
        ))}
      </div>
      <h1 className="mt-2.5 text-xl font-bold tracking-tight text-slate-900 sm:text-4xl">
        {ev.name}
      </h1>
      <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-slate-600 sm:text-sm">
        {ev.tagline}
      </p>
    </div>
  );
}
