"use client";

import { useEffect, useState } from "react";

/** Seeded rows have no real file — show a stand-in so the flow is reviewable. */
export function Proof({
  reference,
  path,
  alt,
}: {
  reference: string;
  path?: string;
  alt: string;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(
    !!path && !path.startsWith("demo://"),
  );

  useEffect(() => {
    if (!path || path.startsWith("demo://")) return;
    let stop = false;
    fetch(`/api/admin/bookings/${reference}/proof`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data: { url: string }) => {
        if (!stop) setUrl(data.url);
      })
      .catch(() => {
        if (!stop) setFailed(true);
      })
      .finally(() => {
        if (!stop) setLoading(false);
      });
    return () => {
      stop = true;
    };
  }, [reference, path]);

  if (loading) {
    return (
      <div
        className="aspect-[3/4] w-full animate-pulse bg-tint"
        role="status"
        aria-label="Loading payment screenshot"
      />
    );
  }

  if (!url || failed) {
    return (
      <div className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 border border-rule2 bg-tint text-center">
        <span className="label-mono text-ink3">UPI success screen</span>
        <span className="label-mono text-ink3">no image on this demo row</span>
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      onError={() => setFailed(true)}
      className="max-h-[28rem] w-full rounded-xl border border-rule bg-paper object-contain"
    />
  );
}
