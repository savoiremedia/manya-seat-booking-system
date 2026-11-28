"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, QrCode, Trash2, Upload, X } from "lucide-react";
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

/**
 * Admin header action: swap the payment QR an exhibitor sees on the booking
 * page, per event. Falls back to the generated UPI QR when no image is set.
 */
export function AdminQrButton() {
  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState<EventLite[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const selected = events?.find((e) => e.id === selectedId) ?? null;

  async function loadEvents(silent = false) {
    setError(null);
    if (!silent) setEvents(null);
    const { data, error: qErr } = await browser()
      .from("event")
      .select("id, slug, name, qr_image_path")
      .order("id");
    if (qErr) {
      setError("Couldn't load the events — check your connection.");
      setEvents([]);
      return;
    }
    const rows = (data ?? []) as unknown as EventLite[];
    setEvents(rows);
    setSelectedId((prev) => prev ?? rows[0]?.id ?? null);
  }

  // open → load the event list (triggered by the click, not an effect)
  function openDialog() {
    setOpen(true);
    void loadEvents();
  }

  // escape closes, background scrolls stay locked
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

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
      // make sure the preview points at the file that was really stored
      await loadEvents(true);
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
      setNotice(`Default UPI QR restored for ${selected.name}.`);
    } catch {
      setError("Couldn't reach the server. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  const currentUrl = qrPublicUrl(selected?.qr_image_path);

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-2 text-xs font-semibold text-foreground transition-colors duration-fast hover:bg-muted sm:text-sm"
      >
        <QrCode size={16} aria-hidden />
        <span className="hidden sm:inline">Change QR</span>
        <span className="sm:hidden">QR</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
          <button
            type="button"
            aria-label="Close"
            onClick={() => setOpen(false)}
            className="absolute inset-0 cursor-default bg-slate-900/50 backdrop-blur-sm"
          />

          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="qr-dialog-title"
            tabIndex={-1}
            className="relative z-10 max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-border bg-card p-5 shadow-xl outline-none sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="qr-dialog-title" className="text-lg font-semibold tracking-tight">
                  Change payment QR
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Upload the UPI QR exhibitors should scan. Leave it empty to use
                  the generated QR.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close dialog"
                className="rounded-lg border border-border p-1.5 text-muted-foreground transition-colors duration-fast hover:bg-muted hover:text-foreground"
              >
                <X size={16} aria-hidden />
              </button>
            </div>

            {events === null ? (
              <div className="mt-6 flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Loading events…
              </div>
            ) : (
              <>
                <fieldset className="mt-5">
                  <legend className="label-mono text-muted-foreground">
                    Event
                  </legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {events.length === 0 && (
                      <p className="text-sm text-muted-foreground">
                        No events found.
                      </p>
                    )}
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
                              : "border-border bg-background text-foreground hover:bg-muted"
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
                  <div className="mt-5 rounded-xl border border-border bg-muted/40 p-4">
                    <div className="flex items-start gap-4">
                      <div className="grid size-28 shrink-0 place-items-center rounded-lg border border-border bg-card p-1.5">
                        {currentUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={currentUrl}
                            alt={`Payment QR for ${selected.name}`}
                            className="size-full object-contain"
                          />
                        ) : (
                          <div className="text-center text-[10px] leading-tight text-muted-foreground">
                            <QrCode
                              className="mx-auto mb-1 size-6"
                              aria-hidden
                            />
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

                        <div className="mt-3 flex flex-wrap gap-2">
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
              </>
            )}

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
          </div>
        </div>
      )}
    </>
  );
}
