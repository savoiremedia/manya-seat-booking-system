import { Suspense } from "react";
import { connection } from "next/server";
import { getEventBundles, freeStallCount, totalTableCount } from "@/lib/catalog";
import { EventList } from "@/components/home/event-list";
import { Hero } from "@/components/home/hero";

async function LiveEvents() {
  await connection();
  const bundles = await getEventBundles();
  return (
    <EventList
      items={bundles.map((b) => ({
        ev: b.doc,
        free: freeStallCount(b.stallRows),
        total: totalTableCount(b.stallRows),
        minPrice: Math.min(...b.stalls.map((s) => s.price)),
      }))}
    />
  );
}

function HeroFallback() {
  return (
    <section className="relative overflow-hidden border-b border-slate-200 bg-slate-50 py-16 sm:py-24">
      <div className="mx-auto w-full max-w-5xl px-5 sm:px-8 text-center animate-pulse">
        <div className="mx-auto h-6 w-48 rounded-full bg-slate-200" />
        <div className="mx-auto mt-6 h-12 w-3/4 rounded-xl bg-slate-200" />
        <div className="mx-auto mt-4 h-6 w-1/2 rounded-lg bg-slate-200" />
      </div>
    </section>
  );
}

function EventsFallback() {
  return (
    <section id="events" className="py-16 sm:py-24 bg-slate-50" aria-busy="true">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 animate-pulse space-y-6">
        <div className="h-8 w-48 rounded-lg bg-slate-200" />
        <div className="grid gap-8 md:grid-cols-2">
          <div className="h-80 w-full rounded-2xl bg-slate-200" />
          <div className="h-80 w-full rounded-2xl bg-slate-200" />
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <Suspense fallback={<HeroFallback />}>
        <Hero />
      </Suspense>
      <Suspense fallback={<EventsFallback />}>
        <LiveEvents />
      </Suspense>
    </>
  );
}
