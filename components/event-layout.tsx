"use client";

import Image from "next/image";

/** Venue layout preview shown on the event page before the stall map. */
export function EventLayout() {
  return (
    <section className="py-8">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 mb-6">
          Venue Layout
        </h2>

        {/* Entrance + Kids Play Area images side by side */}
        <div className="mb-8 flex flex-col sm:flex-row gap-4">
          <div className="shrink-0 w-full sm:w-1/2 rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <Image
              src="/outside-area.jpeg"
              alt="Outside Area — Entry"
              fill
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-cover"
            />
            <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/60 to-transparent text-white text-sm font-medium">
              Outside Area — Entry
            </div>
          </div>
          <div className="shrink-0 w-full sm:w-1/2 rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <Image
              src="/stall-layout.jpeg"
              alt="Kids Play Area"
              fill
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-cover"
            />
            <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/60 to-transparent text-white text-sm font-medium">
              Kids Play Area
            </div>
          </div>
        </div>

        {/* Table layout breakdown */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-slate-50 px-5 py-3">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Stall Arrangement
            </h3>
          </div>
          <div className="px-5 py-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { side: "Top", detail: "13 tables — 7 × 3-seat, 6 × 2-seat" },
                { side: "Middle", detail: "24 × 1-seat tables" },
                { side: "Below Middle", detail: "14 × 2-seat tables" },
                { side: "Bottom", detail: "6 × 3-seat, 6 × 2-seat tables" },
                { side: "Left", detail: "3 × 3-seat tables" },
                { side: "Right", detail: "6 × 2-seat tables" },
              ].map((item) => (
                <div
                  key={item.side}
                  className="rounded-lg border border-slate-200 bg-slate-50/50 p-3"
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                    {item.side}
                  </p>
                  <p className="mt-0.5 text-sm text-slate-700">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Food stalls + screen */}
        <div className="mt-8 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-slate-50 px-5 py-3">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Food & Screen
            </h3>
          </div>
          <div className="px-5 py-4 flex flex-col sm:flex-row gap-6 items-start sm:items-center">
            <div className="flex-1">
              <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                Food Stalls
              </p>
              <p className="mt-0.5 text-sm text-slate-700">
                8 food counters located at the top — free entry (no booking
                required). Stall area sits directly below.
              </p>
            </div>
            <div className="flex-1 flex items-center justify-end sm:justify-start">
              <div className="rounded-xl border border-slate-200 bg-slate-100 p-4 text-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                  Screen
                </span>
                <span className="text-xs font-medium text-slate-700">Far right · Scrollable</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

