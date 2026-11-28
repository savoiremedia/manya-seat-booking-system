export default function MapFallback() {
  return (
    <div className="mx-auto w-full max-w-7xl px-5 pt-10 pb-20 sm:px-8">
      <div
        className="h-9 w-32 animate-pulse rounded-full bg-tint"
        role="status"
        aria-label="Loading event"
      />
      <div className="mt-5 h-40 w-full animate-pulse rounded-3xl bg-tint" />
      <div className="mt-6 h-72 w-full animate-pulse rounded-3xl bg-tint" />
      <span className="sr-only">Loading the stall map…</span>
    </div>
  );
}
