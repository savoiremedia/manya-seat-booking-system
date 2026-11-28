"use client";

import Image from "next/image";
import { useState } from "react";
import { ArrowRight, Loader2, Lock, ShieldCheck } from "lucide-react";

interface Errors {
  name?: string;
  phone?: string;
  instagram?: string;
}

/**
 * The home-page gate: the visitor hands over name / phone / Instagram before
 * the site opens. Full-screen by design — there is no dismiss button.
 */
export function LeadGate() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [instagram, setInstagram] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function validate(): Errors {
    const next: Errors = {};
    if (name.trim().replace(/\s+/g, " ").length < 2) {
      next.name = "Tell us your name so we know who to welcome.";
    }
    if (phone.replace(/\D/g, "").length < 10) {
      next.phone = "Enter a 10-digit phone number we can reach you on.";
    }
    return next;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) {
      // move focus to the first field that needs fixing
      const firstBad = next.name ? "name" : next.phone ? "phone" : null;
      if (firstBad) document.getElementById(firstBad)?.focus();
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, instagram }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setFormError(
          data?.error === "lead_save_failed"
            ? "We couldn't save your details. Check your connection and try again."
            : "Something went wrong. Please check your details and try again.",
        );
        return;
      }
      // the cookie is set — send them to the page they were heading for
      const from = new URLSearchParams(window.location.search).get("from");
      const dest =
        from && from.startsWith("/") && !from.startsWith("//") ? from : "/";
      window.location.assign(dest);
    } catch {
      setFormError("We couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative min-h-dvh overflow-hidden bg-slate-950 text-white">
      {/* backdrop */}
      <div className="absolute inset-0">
        <Image
          src="/events/event-image.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover opacity-25 blur-[2px]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/85 via-slate-950/75 to-slate-950" />
      </div>

      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-2xl flex-col items-center justify-center px-4 py-10 sm:py-16">
        {/* brand */}
        <div className="flex items-center gap-3">
          <Image
            src="/logo.jpeg"
            alt="Event by Manya"
            width={44}
            height={44}
            className="size-11 rounded-full border border-white/25 object-cover"
          />
          <div className="leading-tight">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-300">
              Events By Manya
            </p>
            <p className="text-sm font-medium text-white/80">
              Exhibition stall booking
            </p>
          </div>
        </div>

        {/* card */}
        <div className="mt-8 w-full rounded-3xl border border-white/15 bg-white/[0.07] p-5 shadow-2xl backdrop-blur-xl sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Reserve your stall
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-white/70">
            Enter your details to open the site and see live table availability
            for each exhibition.
          </p>

          <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="name"
                className="block text-xs font-semibold uppercase tracking-wider text-white/80"
              >
                Your name
              </label>
              <input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={!!errors.name}
                aria-describedby={errors.name ? "name-error" : undefined}
                placeholder="Aarti Sharma"
                className={`mt-1.5 w-full rounded-xl border bg-white/95 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 focus:ring-offset-slate-950 ${
                  errors.name ? "border-red-400" : "border-white/25"
                }`}
              />
              {errors.name && (
                <p id="name-error" role="alert" className="mt-1.5 text-xs text-red-300">
                  {errors.name}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="phone"
                className="block text-xs font-semibold uppercase tracking-wider text-white/80"
              >
                Phone number
              </label>
              <input
                id="phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                aria-invalid={!!errors.phone}
                aria-describedby={errors.phone ? "phone-error" : undefined}
                placeholder="98765 43210"
                className={`mt-1.5 w-full rounded-xl border bg-white/95 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 focus:ring-offset-slate-950 ${
                  errors.phone ? "border-red-400" : "border-white/25"
                }`}
              />
              {errors.phone && (
                <p id="phone-error" role="alert" className="mt-1.5 text-xs text-red-300">
                  {errors.phone}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="instagram"
                className="block text-xs font-semibold uppercase tracking-wider text-white/80"
              >
                Instagram{" "}
                <span className="font-normal normal-case tracking-normal text-white/50">
                  (optional)
                </span>
              </label>
              <input
                id="instagram"
                name="instagram"
                type="text"
                inputMode="url"
                autoComplete="url"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="@yourhandle"
                className="mt-1.5 w-full rounded-xl border border-white/25 bg-white/95 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 focus:ring-offset-slate-950"
              />
              <p className="mt-1.5 text-xs text-white/50">
                Where should we send exhibition updates?
              </p>
            </div>

            {formError && (
              <p
                role="alert"
                className="rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 py-3 text-sm text-red-100"
              >
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              aria-busy={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/40 transition hover:bg-indigo-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {busy ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Opening the site…
                </>
              ) : (
                <>
                  Continue to the website
                  <ArrowRight className="size-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 flex items-start gap-2 border-t border-white/10 pt-4 text-xs text-white/50">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" />
            <p>
              Your details are only used to share exhibition updates and confirm
              your booking. No spam.
            </p>
          </div>
        </div>

        <p className="mt-6 inline-flex items-center gap-1.5 text-xs text-white/40">
          <Lock className="size-3.5" />
          One-time entry — you won&apos;t be asked again on this device.
        </p>
      </div>
    </div>
  );
}
