export default function MapFallback() {
  return (
    <div className="mx-auto w-full max-w-6xl px-5 pt-10 pb-20 sm:px-8">
      <div
        className="h-8 w-40 animate-pulse bg-tint"
        role="status"
        aria-label="Loading event"
      />
      <div className="mt-6 h-10 w-2/3 animate-pulse bg-tint" />
      <div className="mt-8 h-72 w-full animate-pulse bg-tint" />
      <span className="sr-only">Loading the seat map…</span>
    </div>
  );
}
