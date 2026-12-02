"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

/**
 * Small payment-proof thumbnail for the bookings table.
 * The signed URL is minted on demand by the admin-only proof route, so the
 * image (and the full-size view) always stays behind auth.
 */
export function ProofThumb({
  reference,
  path,
  name,
}: {
  reference: string;
  path?: string | null;
  name: string;
}) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!path) {
    return <span className="text-muted-foreground">—</span>;
  }
  if (path.startsWith("demo://")) {
    return <span className="label-mono text-muted-foreground">Demo</span>;
  }

  const src = `/api/admin/bookings/${reference}/proof?raw=1`;
  const alt = `Payment screenshot from ${name || "customer"}`;

  if (failed) {
    return (
      <a
        href={src}
        target="_blank"
        rel="noopener noreferrer"
        className="label-mono text-muted-foreground underline underline-offset-4 transition-colors duration-fast hover:text-foreground"
      >
        Open
      </a>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`View payment screenshot from ${name || "customer"}`}
        className="block size-14 overflow-hidden rounded-md border border-border bg-muted transition-colors duration-fast hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4 sm:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-full max-w-3xl flex-col items-center gap-3"
          >
            <button
              type="button"
              autoFocus
              onClick={() => setOpen(false)}
              aria-label="Close screenshot"
              className="absolute -top-1 right-0 z-10 inline-flex size-9 items-center justify-center rounded-full bg-card text-foreground shadow-lift transition-colors duration-fast hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X aria-hidden className="size-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt}
              className="max-h-[85vh] w-auto max-w-full rounded-lg border border-border bg-card object-contain"
            />
            <a
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              className="label-mono text-paper/80 underline underline-offset-4 transition-colors duration-fast hover:text-paper"
            >
              Open in new tab
            </a>
          </div>
        </div>
      )}
    </>
  );
}
