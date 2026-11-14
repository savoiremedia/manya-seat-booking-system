import Link from "next/link";
import { getEventBundle } from "@/lib/catalog";
import { BookingFlow } from "./booking-flow";

type Params = { params: Promise<{ id: string }> };

export default async function EventPage({ params }: Params) {
  const { id } = await params;
  const bundle = await getEventBundle(id);

  if (!bundle) {
    return (
      <div className="mx-auto w-full max-w-7xl px-5 py-24 sm:px-8">
        <p className="label-mono text-alarm">Event not found</p>
        <h1 className="mt-4 text-3xl">No event with that name.</h1>
        <Link
          href="/"
          className="label-mono mt-6 inline-block rounded-full border border-rule2 bg-surface px-4 py-2 text-ink2 transition-colors duration-fast hover:border-ink hover:text-ink"
        >
          ← Back to events
        </Link>
      </div>
    );
  }

  return <BookingFlow bundle={bundle} />;
}
