import { Suspense } from "react";
import { connection } from "next/server";
import { getEventBundles, freeCount } from "@/lib/catalog";
import { EventList } from "@/components/home/event-list";
import { Hero } from "@/components/home/hero";

/** Availability is live DB data — defer to request time behind Suspense so
 *  the page shell still prerenders. */
async function LiveEvents() {
  await connection();
  const bundles = await getEventBundles();
  return (
    <EventList
      items={bundles.map((b) => ({
        ev: b.doc,
        free: freeCount(b.rows),
        total: b.rows.length,
        minPrice: Math.min(...b.seats.map((s) => s.price)),
      }))}
    />
  );
}

function EventsFallback() {
  return (
    <section id="events" className="py-16 sm:py-24" aria-busy="true">
      <div
        className="mx-auto h-12 w-64 max-w-full animate-pulse bg-tint"
        role="status"
        aria-label="Loading events"
      />
      <div className="mx-auto mt-12 max-w-4xl space-y-4">
        <div className="h-24 w-full animate-pulse bg-tint" />
        <div className="h-24 w-full animate-pulse bg-tint" />
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <Hero />
      <Suspense fallback={<EventsFallback />}>
        <LiveEvents />
      </Suspense>
      
    </>
  );
}
