"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, QrCode, Trash2, Upload, X } from "lucide-react";
import Link from "next/link";
import { AdminChrome } from "@/components/admin-chrome";
import { browser } from "@/lib/supabase/client";
import { qrPublicUrl } from "@/lib/payment-qr";

interface EventLite {
  id: string;
  slug: string;
  name: string;
  qr_image_path: string | null;
}

/** Downscale + compress on-device so a 4 MB phone photo still fits the bucket. */
async function toCompressedDataUrl(file: File, max = 1200): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.9);
}

/** Admin page: swap the payment QR an exhibitor sees on the booking page,
    per event. Falls back to the generated UPI QR when no image is set. */
export default function AdminQrPage() {
  const [events, setEvents] = useState<EventLite[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const selected = events?.find((e) => e.id === selectedId) ?? null;

  async function loadEvents() {
    setError(null);
    setEvents(null);
    browser()
      .from("event")
      .select("id, slug, name, qr_image_path")
      .order("id")
      .then(
        ({ data, error: qErr }: { data: unknown; error: unknown }) => {
        if (qErr) {
          setError("Couldn't load the events — check your connection.");
          setEvents([]);
          return;
        }
        const rows = (data ?? []) as unknown as EventLite[];
        setEvents(rows);
        if (rows.length > 0) {
          setSelectedId(rows[0].id);
        }
      });
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadEvents();
  }, []);

  async function onPick(file: File | undefined | null) {
    if (!file || !selected) return;
    setError(null);
    setNotice(null);

    if (!file.type.startsWith("image/")) {
      setError("That's not an image — upload a PNG, JPG or WebP file.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError("That file is over 8 MB. Crop it or re-save it smaller.");
      return;
    }

    setBusy(true);
    try {
      const image = await toCompressedDataUrl(file);
      const res = await fetch("/api/admin/qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: selected.id, image }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(
          data?.error === "image_too_large"
            ? "That image is still over 2 MB. Use a smaller file."
            : "Couldn't upload the QR — try again.",
        );
        return;
      }
      const saved = await res.json().catch(() => ({}));
      setEvents(
        (prev) =>
          prev?.map((e) =>
            e.id === selected.id
              ? { ...e, qr_image_path: saved.path ?? e.qr_image_path }
              : e,
          ) ?? prev,
      );
      await new Promise((r) => setTimeout(r, 300));
      loadEvents();
      setNotice(`QR updated for ${selected.name}.`);
    } catch {
      setError("Couldn't read that image. Try a different file.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function removeQr() {
    if (!selected) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch(
        `/api/admin/qr?eventId=${encodeURIComponent(selected.id)}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        setError("Couldn't remove the QR — try again.");
        return;
      }
      setEvents(
        (prev) =>
          prev?.map((e) =>
            e.id === selected.id ? { ...e, qr_image_path: null } : e,
          ) ?? prev,
      );
      loadEvents();
      setNotice(`Default UPI QR restored for ${selected.name}.`);
    } catch {
      setError("Couldn't reach the server. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  const currentUrl = qrPublicUrl(selected?.qr_image_path);

  return (
    <AdminChrome
      title="Change payment QR"
      subtitle="Upload the UPI QR exhibitors should scan. Leave it empty to use the generated QR."
      actions={
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted sm:text-sm"
        >
          <X size={14} aria-hidden />
          Back to admin
        </Link>
      }
    >
      {events === null ? (
        <div className="mt-6 flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Loading events…
        </div>
      ) : (
        <>
          {events.length === 0 && (
            <div className="mt-6 rounded-3xl border border-border px-6 py-10 text-center">
              <p className="text-muted-foreground">No events found.</p>
            </div>
          )}

          <div className="mt-6">
            <fieldset className="mt-5">
              <legend className="label-mono text-muted-foreground">
                Event
              </legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {events.map((ev) => {
                  const active = ev.id === selectedId;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(ev.id);
                        setNotice(null);
                        setError(null);
                      }}
                      aria-pressed={active}
                      className={`rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors duration-fast ${
                        active
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-background text-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <span className="block truncate">{ev.name}</span>
                      <span
                        className={`mt-0.5 block text-[10px] font-medium ${
                          active ? "text-background/70" : "text-muted-foreground"
                        }`}
                      >
                        {ev.qr_image_path ? "Custom QR" : "Default UPI QR"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {selected && (
              <div className="mt-6 rounded-xl border border-border bg-muted/40 p-6">
                <div className="flex flex-col lg:flex-row gap-6 items-start">
                  <div className="grid size-32 shrink-0 place-items-center rounded-lg border border-border bg-card p-2">
                    {currentUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={currentUrl}
                        alt={`Payment QR for ${selected.name}`}
                        className="size-full object-contain"
                      />
                    ) : (
                      <div className="text-center text-[10px] leading-tight text-muted-foreground">
                        <QrCode className="mx-auto mb-1 size-8" aria-hidden />
                        Generated UPI QR
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{selected.name}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      PNG, JPG or WebP · up to 2 MB after compression.
                    </p>

                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      aria-label="Payment QR image"
                      onChange={(e) => void onPick(e.target.files?.[0])}
                    />

                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => fileRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold transition-colors duration-fast hover:bg-muted disabled:opacity-60"
                      >
                        {busy ? (
                          <Loader2 className="size-3.5 animate-spin" aria-hidden />
                        ) : (
                          <Upload className="size-3.5" aria-hidden />
                        )}
                        Upload new QR
                      </button>

                      {selected.qr_image_path && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void removeQr()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive transition-colors duration-fast hover:bg-destructive/20 disabled:opacity-60"
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-lg border-l-4 border-destructive bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          {notice && (
            <p className="mt-4 rounded-lg border-l-4 border-emerald-500 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              {notice}
            </p>
          )}
        </>
      )}
    </AdminChrome>
  );
}
