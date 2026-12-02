"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { rupees, shortTime } from "@/lib/format";
import type { Booking, BookingStatus, EventDoc, Stall } from "@/lib/types";
import { OrganizerContact } from "@/components/organizer-contact";
import { ChevronLeft, ChevronRight, Upload } from "lucide-react";

const STEPS = [
  { key: "held", n: "01", label: "Tables held" },
  { key: "pending_review", n: "02", label: "Screenshot submitted" },
  { key: "approved", n: "03", label: "Admin verified" },
  { key: "receipt", n: "04", label: "Receipt issued" },
] as const;

const COPY: Record<
  BookingStatus,
  { title: string; body: string; tone: string }
> = {
  held: {
    title: "Stall waiting for your payment",
    body: "Scan the QR, pay, and upload the screenshot. Your hold expires when the countdown ends.",
    tone: "text-wait",
  },
  pending_review: {
    title: "Screenshot received — under review",
    body: "Our team is checking the payment now. The tables stay white until they confirm it.",
    tone: "text-wait",
  },
  approved: {
    title: "Payment confirmed — you're in",
    body: "The tables are locked in and marked booked on the map. Your receipt is ready to view or print.",
    tone: "text-book",
  },
  rejected: {
    title: "We couldn't match that payment",
    body: "The screenshot didn't match the amount or reference. The tables went back to the pool — try again if they're still free.",
    tone: "text-alarm",
  },
  expired: {
    title: "This hold expired",
    body: "The tables were released because the payment wasn't submitted in time. You can pick them again if they're free.",
    tone: "text-alarm",
  },
};

function stepIndex(status: BookingStatus): number {
  if (status === "held") return 0;
  if (status === "pending_review") return 1;
  if (status === "approved") return 2;
  return status === "rejected" ? 1 : 0;
}

interface Payload {
  booking: Booking;
  event: EventDoc;
  stalls: Stall[];
  /** remaining-payment state (Storage-only), present for approved bookings */
  remaining?: { uploaded: boolean; paid: boolean } | null;
}

/** Downscale + compress on-device so we never upload a huge phone photo. */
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

function StatusInner() {
  const { id } = useParams<{ id: string }>();
  const [payload, setPayload] = useState<Payload | null>(null);
  const [missing, setMissing] = useState(false);

  // remaining-payment upload state
  const [rPreview, setRPreview] = useState<string | null>(null);
  const [rBusy, setRBusy] = useState(false);
  const [rError, setRError] = useState<string | null>(null);
  const [justUploaded, setJustUploaded] = useState(false);
  const rFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    async function load() {
      try {
        const res = await fetch(`/api/bookings/${id}`, { cache: "no-store" });
        if (!res.ok) throw new Error("not found");
        const data = (await res.json()) as Payload;
        if (stop) return;
        setPayload(data);
        // keep polling while the booking can still change on its own
        // (or an approved booking is waiting on the balance check)
        const live =
          data.booking.status === "held" ||
          data.booking.status === "pending_review" ||
          (data.booking.status === "approved" &&
            !!data.remaining?.uploaded &&
            !data.remaining.paid);
        if (!live && timer) {
          clearInterval(timer);
          timer = null;
        }
      } catch {
        if (!stop) setMissing(true);
      }
    }

    void load();
    timer = setInterval(() => {
      void load();
    }, 4000);

    return () => {
      stop = true;
      if (timer) clearInterval(timer);
    };
  }, [id]);

  const booking = payload?.booking;
  const ev = payload?.event;
  const stalls = payload?.stalls;
  const stallLabel = (stalls ?? []).map((s) => s.label).join(", ");
  const tableCount = (stalls ?? []).reduce((n, s) => n + s.tables, 0);

  if (missing && !payload) {
    return (
      <div className="mx-auto w-full max-w-4xl px-5 py-24 sm:px-8">
        <p className="label-mono text-alarm">Booking not found</p>
        <h1 className="mt-4 text-3xl">Nothing under that reference.</h1>
        <Link
          href="/lookup"
          className="label-mono mt-6 inline-block rounded-full border border-rule2 px-4 py-2 text-ink2 transition-colors duration-fast hover:border-ink hover:text-ink"
        >
          Look it up by phone
        </Link>
      </div>
    );
  }

  if (!booking || !ev || !stalls) {
    return (
      <div className="mx-auto w-full max-w-4xl px-5 pt-10 pb-20 sm:px-8">
        <div
          className="h-9 w-32 animate-pulse rounded-full bg-tint"
          role="status"
          aria-label="Loading status"
        />
        <div className="mt-5 h-44 w-full animate-pulse rounded-3xl bg-tint" />
      </div>
    );
  }

  const released =
    booking.status === "rejected" &&
    (booking.decisionNote?.startsWith("[released]") ?? false);
  const copy = released
    ? {
        title: "Booking released",
        body: "The tables were released back to the pool. You can pick them again if they're still free.",
        tone: "text-alarm",
      }
    : COPY[booking.status];
  const current = stepIndex(booking.status);
  const done = booking.status === "approved";

  const total = stalls.reduce((n, s) => n + s.price, 0);
  const balance = Math.max(0, total - booking.amount);
  const remaining = payload.remaining ?? null;
  const uploaded = remaining?.uploaded || justUploaded;
  const paid = remaining?.paid ?? false;

  async function onPickRemaining(file: File | undefined | null) {
    setRError(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setRError("That's not an image. Upload a PNG or JPG screenshot.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setRError("That file is over 5 MB. Crop or re-save the screenshot.");
      return;
    }
    setRBusy(true);
    try {
      setRPreview(await shrink(file));
    } catch {
      setRError("Couldn't read that image. Try a different screenshot.");
    } finally {
      setRBusy(false);
    }
  }

  async function confirmRemaining() {
    if (!rPreview || !booking) return;
    setRBusy(true);
    setRError(null);
    try {
      const res = await fetch(`/api/bookings/${booking.id}/remaining`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: rPreview }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setRError(
          data?.error === "image_too_large"
            ? "That image is over 2 MB. Crop or re-save the screenshot."
            : data?.error === "not_approved"
              ? "This booking can't take a remaining-payment screenshot right now."
              : "Upload failed — check your connection and try again.",
        );
        return;
      }
      setRPreview(null);
      setJustUploaded(true);
      if (rFileRef.current) rFileRef.current.value = "";
    } catch {
      setRError("Upload failed — check your connection and try again.");
    } finally {
      setRBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-5 pt-10 pb-20 sm:px-8">
      <Link
        href={`/events/${ev.id}`}
        className="label-mono inline-flex items-center gap-1 text-ink2 transition-colors duration-fast hover:border-ink hover:text-ink"
      >
        <ChevronLeft size={20} /> {ev.name}
      </Link>

      {/* ——— status header card ——— */}
      <div className="">
        <h1
          className={`mt-3 font-heading text-3xl leading-[1.05] sm:text-4xl ${copy.tone}`}
        >
          {copy.title}
        </h1>
        <p className="mt-4 max-w-2xl text-ink2">{copy.body}</p>
      </div>

      {/* ——— remaining-payment upload (approved bookings with a balance) ——— */}
      {done && balance > 0 && (
        <section
          aria-label="Remaining payment"
          className="mt-6 rounded-3xl bg-surface px-5 py-5 shadow-lift"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="label-mono text-ink3">Remaining payment</p>
              <p className="tabular mt-1 text-2xl font-medium">
                {rupees(balance)}
              </p>
              <p className="mt-2 max-w-md text-sm text-ink2">
                Pay the balance by UPI to{" "}
                <span className="tabular font-medium text-ink">{ev.upi}</span>{" "}
                and upload the payment screenshot here.
              </p>
              <p className="mt-2 font-bold  text-sm text-red-500">Note: Please Upload you remainig payment screen short befor the 7 days of event otherwise your seat will be released. deadine is 18/12/2026</p>
            </div>
            <span
              className={`label-mono rounded-full px-3 py-1 ${
                paid ? "bg-booktint text-book" : "bg-stamptint text-stamp"
              }`}
            >
              {paid ? "Received ✓" : uploaded ? "Waiting for check" : "Due now"}
            </span>
          </div>

          {paid ? (
            <p className="label-mono mt-4 text-book">
              Balance received — nothing more to pay.
            </p>
          ) : (
            <div className="mt-4">
              {uploaded && (
                  <p className="label-mono mb-3 text-ink2">
                    Screenshot uploaded — we&apos;ll confirm shortly. You can
                    upload a newer one if needed.
                  </p>                  
              )}
              <input
                ref={rFileRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => void onPickRemaining(e.target.files?.[0])}
              />
              {rPreview ? (
                <div className="flex flex-wrap items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={rPreview}
                    alt="Remaining payment screenshot preview"
                    className="size-16 rounded-lg border border-rule object-cover"
                  />
                  <button
                    type="button"
                    onClick={confirmRemaining}
                    disabled={rBusy}
                    aria-busy={rBusy}
                    className="label-mono rounded-full bg-ink px-5 py-3 text-paper transition-all duration-fast ease-ledger hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-px disabled:opacity-60"
                  >
                    {rBusy ? "Uploading…" : "Upload screenshot"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRPreview(null);
                      if (rFileRef.current) rFileRef.current.value = "";
                    }}
                    disabled={rBusy}
                    className="label-mono text-ink3 underline underline-offset-4 transition-colors duration-fast hover:text-ink"
                  >
                    Choose another
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => rFileRef.current?.click()}
                  className="label-mono inline-flex items-center gap-2 rounded-full border border-rule2 px-5 py-3 text-ink2 transition-colors duration-fast hover:border-ink hover:text-ink focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
                >
                  <Upload size={16} /> Choose screenshot
                </button>
              )}
              {rError && (
                <p role="alert" className="mt-3 text-sm text-alarm">
                  {rError}
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* Ticket summary — one rounded ledger card */}
      <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-4 rounded-3xl  bg-surface px-5 py-5 shadow-lift sm:grid-cols-4">
        {[
          [tableCount === 1 ? "Table" : "Tables", stallLabel],
          ["Paid", rupees(booking.amount)],
          ["Status", released ? "released" : booking.status.replace("_", " ")],
          ["Ref", booking.id.toUpperCase()],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="label-mono text-ink3">{k}</dt>
            <dd className="tabular mt-1 text-base font-medium capitalize">
              {v}
            </dd>
          </div>
        ))}
      </dl>

      {/* Timeline — rounded card, status as chips */}
      <ol className="mt-6 overflow-hidden rounded-3xl bg-surface shadow-lift">
        {STEPS.map((s, i) => {
          const state = i < current ? "done" : i === current ? "now" : "todo";
          return (
            <li
              key={s.key}
              className="grid grid-cols-[3rem_1fr_auto] items-center gap-4 border-b border-rule px-5 py-4 last:border-b-0"
            >
              <span
                className={`label-mono ${
                  state === "todo" ? "text-ink3" : "text-stamp"
                }`}
              >
                {s.n}
              </span>
              <span
                className={
                  state === "todo" ? "text-ink3" : "font-medium text-ink"
                }
              >
                {s.label}
              </span>
              <span
                className={`label-mono  rounded-full  px-2 ${
                  state === "done"
                    ? " bg-booktint text-book"
                    : state === "now"
                      ? " bg-stamptint text-stamp"
                      : " text-ink3"
                }`}
              >
                {state === "done" ? "Done" : state === "now" ? "Now" : "—"}
              </span>
            </li>
          );
        })}
      </ol>

      {booking.decidedAt && (
        <p className="label-mono mt-4 text-ink3">
          {released ? "Released" : "Checked"} {shortTime(booking.decidedAt)}
          {booking.decisionNote
            ? ` · “${
                released
                  ? booking.decisionNote.replace(/^\[released\]\s*/, "")
                  : booking.decisionNote
              }”`
            : ""}
        </p>
      )}

      <div className="mt-8 flex flex-wrap gap-3">
        {booking.status === "held" && (
          <Link
            href={`/booking/${booking.id}`}
            className="label-mono inline-flex gap-3 items-center rounded-full bg-ink px-5 py-3 text-paper transition-all duration-fast ease-ledger hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-px"
          >
            <ChevronLeft /> Back to payment
          </Link>
        )}
        {done && (
          <Link
            href={`/receipt/${booking.id}`}
            className="label-mono inline-flex items-center gap-2
             rounded-full bg-ink px-5 py-3 text-paper transition-all duration-fast ease-ledger hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-px"
          >
            View receipt <ChevronRight />
          </Link>
        )}
        {(booking.status === "rejected" || booking.status === "expired") && (
          <Link
            href={`/events/${ev.id}`}
            className="label-mono rounded-full bg-ink px-5 py-3 text-paper transition-all duration-fast ease-ledger hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-px"
          >
            Pick your tables again →
          </Link>
        )}
        <Link
          href="/lookup"
          className="label-mono rounded-full border border-rule2 px-5 py-3 text-ink2 transition-colors duration-fast hover:border-ink hover:text-ink"
        >
          All my bookings
        </Link>
      </div>

      <OrganizerContact />

      <p className="mt-8 text-sm text-ink3">
        This page updates on its own — leave it open while we check.
        {booking.emailSentAt && " A copy of the receipt is in your inbox."}
      </p>
    </div>
  );
}

const StatusFallback = () => (
  <div className="mx-auto w-full max-w-4xl px-5 pt-10 pb-20 sm:px-8">
    <div
      className="h-9 w-32 animate-pulse rounded-full bg-tint"
      role="status"
      aria-label="Loading status"
    />
    <div className="mt-5 h-44 w-full animate-pulse rounded-3xl bg-tint" />
  </div>
);

export default function StatusPage() {
  return (
    <Suspense fallback={<StatusFallback />}>
      <StatusInner />
    </Suspense>
  );
}
