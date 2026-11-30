"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { mmss, rupees } from "@/lib/format";
import type { Booking, EventDoc, Stall } from "@/lib/types";
import { ChevronLeft } from "lucide-react";

interface Payload {
  booking: Booking;
  event: EventDoc;
  stalls: Stall[];
}

/** Downscale + compress on-device so we never upload a 5 MB phone photo. */
async function shrink(file: File, max = 1600): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.82);
}

function BookingInner() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [payload, setPayload] = useState<Payload | null>(null);
  const [missing, setMissing] = useState(false);

  const [qr, setQr] = useState<string | null>(null);
  const [qrBroken, setQrBroken] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [, tick] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let stop = false;
    fetch(`/api/bookings/${id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data: Payload) => {
        if (!stop) setPayload(data);
      })
      .catch(() => {
        if (!stop) setMissing(true);
      });
    return () => {
      stop = true;
    };
  }, [id]);

  const booking = payload?.booking;
  const ev = payload?.event;
  const stalls = payload?.stalls;
  const stallLabel = (stalls ?? []).map((s) => s.label).join(", ");
  const tableCount = (stalls ?? []).reduce((n, s) => n + s.tables, 0);
  /** admin-uploaded QR for this event — falls back to the generated UPI QR */
  const customQr = ev?.qrImage ?? null;

  const upiUri =
    ev && booking
      ? `upi://pay?pa=${ev.upi}&pn=${encodeURIComponent(ev.payee)}&am=${
          booking.amount
        }&cu=INR&tn=${encodeURIComponent(booking.id)}`
      : "";

  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!upiUri) return;
    QRCode.toDataURL(upiUri, {
      margin: 1,
      width: 320,
      color: { dark: "#16150f", light: "#ffffff" },
    })
      .then(setQr)
      .catch(() => setError("Could not render the QR code."));
  }, [upiUri]);

  // already submitted — offer the status page instead of re-uploading
  useEffect(() => {
    if (booking && booking.status !== "held") {
      router.replace(`/booking/${booking.id}/status`);
    }
  }, [booking, router]);

  if (missing) {
    return (
      <div className="mx-auto w-full max-w-xl px-5 py-24 sm:px-8">
        <p className="label-mono text-alarm">Booking not found</p>
        <h1 className="mt-4 text-3xl">This hold has expired or never existed.</h1>
        <p className="mt-4 text-ink2">
          Holds last 15 minutes. Pick the table again from the event page.
        </p>
        <Link
          href="/"
          className="label-mono mt-6 inline-block rounded-full border border-rule2 px-4 py-2 text-ink2 transition-colors duration-fast hover:border-ink hover:text-ink"
        >
          ← Back to events
        </Link>
      </div>
    );
  }

  if (!booking || !ev || !stalls) {
    return (
      <div className="mx-auto w-full max-w-5xl px-5 pt-10 pb-20 sm:px-8">
        <div
          className="h-9 w-32 animate-pulse rounded-full bg-tint"
          role="status"
          aria-label="Loading booking"
        />
        <div className="mt-5 h-44 w-full animate-pulse rounded-3xl bg-tint" />
      </div>
    );
  }

  const left =
    booking.status === "held" && booking.expiresAt
      ? Math.max(0, Math.round((booking.expiresAt - Date.now()) / 1000))
      : null;
  const expired = left === 0;

  async function onPick(file: File | undefined | null) {
    setError(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("That's not an image. Upload a PNG or JPG screenshot.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("That file is over 5 MB. Crop or re-save the screenshot.");
      return;
    }
    setBusy(true);
    try {
      setPreview(await shrink(file));
    } catch {
      setError("Couldn't read that image. Try a different screenshot.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!preview || !booking) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/bookings/${booking.id}/proof`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: preview }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (res.status === 409) {
          router.replace(`/booking/${booking.id}/status`);
          return;
        }
        setError(
          data?.error === "image_too_large"
            ? "That image is over 2 MB. Crop or re-save the screenshot."
            : "Upload failed — check your connection and try again.",
        );
        return;
      }
      router.push(`/booking/${booking.id}/status`);
    } catch {
      setError("Upload failed — check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-6 pb-20 sm:px-8 sm:pt-10">
      <Link
        href={`/events/${ev.id}`}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:border-slate-300 hover:text-slate-900"
      >
        <ChevronLeft className="size-4" /> Back to the floor plan
      </Link>

      {/* ——— event header card ——— */}
      <div className="mt-4 sm:mt-5 rounded-2xl border border-slate-200 bg-white px-4 py-4 sm:px-6 sm:py-5 shadow-xs">
        <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-slate-900">
          {ev.name}
        </h1>
        <div className="mt-2.5 flex flex-wrap gap-1.5 sm:gap-2">
          {[ev.date, ev.time, `Table${tableCount === 1 ? "" : "s"}: ${stallLabel}`].map(
            (t) => (
              <span
                key={t}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600"
              >
                {t}
              </span>
            ),
          )}
        </div>
      </div>

      {expired && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-xs sm:text-sm text-red-700"
        >
          This hold has expired — those tables are free again.{" "}
          <Link
            href={`/events/${ev.id}`}
            className="font-semibold underline underline-offset-4"
          >
            Select it again from the floor plan
          </Link>
          .
        </p>
      )}

      <div className="mt-5 sm:mt-6 grid gap-6 md:grid-cols-2">
        {/* ── Pay ────────────────────────────────────────── */}
        <section className="rounded-3xl border border-rule2 bg-surface p-5 shadow-lift sm:p-6">
          <div className="flex items-baseline justify-between gap-3 border-b border-rule pb-3">
            <h2 className="label-mono text-ink3">1 · Scan &amp; pay</h2>
            {left !== null && !expired && (
              /* server bakes 00:00 (module-eval clock) vs client's live clock —
                 client value wins after hydration; suppress the #418 mismatch */
              <span
                className="label-mono tabular rounded-full bg-stamptint px-2.5 py-1 text-alarm"
                suppressHydrationWarning
              >
                {mmss(left)} left
              </span>
            )}
          </div>

          <div className="mt-5 flex flex-col items-center rounded-2xl bg-tint px-4 py-6">
            {customQr && !qrBroken ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={customQr}
                alt={`Payment QR for ${ev.name}`}
                width={224}
                height={224}
                onError={() => setQrBroken(true)}
                className="size-56 md:size-60 xl:size-64 rounded-2xl bg-white p-1"
              />
            ) : qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qr}
                alt={`UPI QR code for ${rupees(booking.amount)}`}
                width={224}
                height={224}
                className="size-56 md:size-60 xl:size-64 rounded-2xl bg-white p-1"
              />
            ) : (
              <div
                className="size-56 animate-pulse rounded-2xl bg-surface"
                role="status"
                aria-label="Rendering QR code"
              />
            )}
            <p className="tabular mt-5 text-3xl font-medium">
              {rupees(booking.amount)}
            </p>
            <p className="label-mono mt-2 text-ink3">{ev.upi}</p>
            <p className="label-mono mt-2 text-ink3">GPay No.+91 9322333700</p>
            <Link
              href={upiUri}
              className="mt-4 w-full sm:w-auto inline-flex items-center justify-center rounded-lg bg-indigo-600 px-6 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors"
            >
              Open in UPI app (GPay / PhonePe / Paytm)
            </Link>
          </div>

          <ol className="mt-5 flex flex-col gap-3 text-sm text-ink2">
            <li>
              <span className="label-mono mr-2 text-ink">01</span>
              Scan with any UPI app, or tap the button above.
            </li>
            <li>
              <span className="label-mono mr-2 text-ink">02</span>
              Pay exactly {rupees(booking.amount)} — no more, no less.
            </li>
            <li>
              <span className="label-mono mr-2 text-ink">03</span>
              Keep the success screen open for the next step.
            </li>
          </ol>
        </section>

        {/* ── Upload ─────────────────────────────────────── */}
        <section className="rounded-3xl border border-rule2 bg-surface p-5 shadow-lift sm:p-6">
          <div className="flex items-baseline justify-between gap-3 border-b border-rule pb-3">
            <h2 className="label-mono text-ink3">2 · Upload screenshot</h2>
            <span className="label-mono text-ink3">JPG/PNG · 2 MB</span>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void onPick(e.dataTransfer.files?.[0]);
            }}
            className={`mt-5 rounded-2xl border bg-tint p-4 transition-colors duration-fast ${
              dragging ? "border-stamp bg-stamptint" : "border-rule2"
            }`}
          >
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              aria-label="Payment screenshot"
              onChange={(e) => void onPick(e.target.files?.[0])}
            />

            {preview ? (
              <div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={preview}
                  alt="Your uploaded payment screenshot"
                  className="max-h-72 w-full rounded-xl border border-rule object-contain"
                />
                <div className="mt-3 flex items-center justify-between gap-3">
                  <p className="label-mono text-book">Ready to submit</p>
                  <button
                    type="button"
                    onClick={() => {
                      setPreview(null);
                      if (fileRef.current) fileRef.current.value = "";
                    }}
                    className="label-mono text-ink3 underline underline-offset-4 hover:text-ink"
                  >
                    Replace
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
                <p className="text-sm text-ink2">
                  {busy
                    ? "Optimising image…"
                    : "Drag the payment screenshot here"}
                </p>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={busy}
                  aria-busy={busy}
                  className="label-mono cursor-pointer rounded-full border border-ink px-5 py-2.5 transition-colors duration-fast hover:bg-ink hover:text-paper focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-tint disabled:opacity-60"
                >
                  Choose image
                </button>
              </div>
            )}
          </div>

          {/* reserved so the message appearing can't move the submit button */}
          <div className="mt-3 min-h-5">
            {error && (
              <p
                role="alert"
                className="rounded-lg border-l-4 border-alarm bg-stamptint/60 px-3 py-2 text-sm text-alarm"
              >
                {error}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={confirm}
            disabled={!preview || busy || expired}
            aria-busy={busy}
            className="mt-5 w-full rounded-lg bg-indigo-600 px-4 py-3.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed"
          >
            {busy ? "Working…" : "Submit for verification →"}
          </button>
          {!preview && !busy && (
            <p className="mt-2 text-xs text-ink3">
              Upload the screenshot to submit — the button unlocks then.
            </p>
          )}

          <div className="mt-6 rounded-2xl bg-tint px-4 py-3 text-sm text-ink2">
            <p className="label-mono text-ink3 mb-2">Your details</p>
            <dl className="flex flex-col gap-1.5">
              <div className="flex justify-between gap-4">
                <dt>Exhibitor</dt>
                <dd className="text-right text-ink">{booking.name}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>Firm</dt>
                <dd className="truncate text-right text-ink">
                  {booking.firmName ?? "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>Product</dt>
                <dd className="truncate text-right text-ink">
                  {booking.product ?? "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>Email</dt>
                <dd className="truncate text-right text-ink">{booking.email ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt>Phone</dt>
                <dd className="text-right text-ink">{booking.phone}</dd>
              </div>
            </dl>
          </div>
        </section>
      </div>
    </div>
  );
}

const PageFallback = () => (
  <div className="mx-auto w-full max-w-5xl px-5 pt-10 pb-20 sm:px-8">
    <div
      className="h-9 w-32 animate-pulse rounded-full bg-tint"
      role="status"
      aria-label="Loading booking"
    />
    <div className="mt-5 h-44 w-full animate-pulse rounded-3xl bg-tint" />
  </div>
);

export default function BookingPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <BookingInner />
    </Suspense>
  );
}
