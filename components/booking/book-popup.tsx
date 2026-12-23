import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { unitSizeLabel } from "@/components/hall-map";
import { OrganizerContact } from "@/components/organizer-contact";
import { rupees } from "@/lib/format";
import type { Stall, StallState } from "@/lib/types";
import { Countdown, type Hold } from "./countdown";
import { Field, type Errors } from "./field";

/** Confirm-and-pay popup: table picker, pricing, exhibitor form, submit.
 *  Mounts only while open, so form / error state resets on close for free. */
export function BookPopup({
  eventSlug,
  title,
  isHall,
  stalls,
  liveStates,
  picked,
  pickedLabels,
  pickedTables,
  total,
  advanceAmount,
  holdAmount,
  hold,
  notice,
  busy,
  paymentMode,
  setPaymentMode,
  setBusy,
  setNotice,
  onTogglePick,
  onRemove,
  onClear,
  onExpire,
  onCancel,
  onSubmitted,
}: {
  eventSlug: string;
  title: string;
  isHall: boolean;
  stalls: Stall[];
  liveStates: Record<string, StallState>;
  picked: Stall[];
  pickedLabels: string;
  pickedTables: number;
  total: number;
  advanceAmount: number;
  holdAmount: number;
  hold: Hold | null;
  notice: string | null;
  busy: boolean;
  paymentMode: "advance" | "full";
  setPaymentMode: (m: "advance" | "full") => void;
  setBusy: (b: boolean) => void;
  setNotice: (n: string | null) => void;
  onTogglePick: (stall: Stall, state: StallState) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onExpire: () => void;
  onCancel: () => void;
  onSubmitted: () => void;
}) {
  const router = useRouter();
  const panelRef = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState({
    name: "",
    firmName: "",
    product: "",
    phone: "",
    email: "",
  });
  const [errors, setErrors] = useState<Errors>({});

  /* focus first field, trap Tab, lock body scroll while open */
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>("#f-name")?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
        return;
      }
      if (e.key !== "Tab") return;
      const node = panelRef.current;
      if (!node) return;
      const focusables = [
        ...node.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ].filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function validate(): Errors {
    const e: Errors = {};
    if (!form.name.trim()) e.name = "Enter the exhibitor name.";
    if (!form.firmName.trim()) e.firmName = "Enter your firm name.";
    if (!form.product.trim()) e.product = "Tell us what you are exhibiting.";
    if (
      form.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())
    )
      e.email = "Enter a valid email, or leave it blank.";
    if (form.phone.replace(/\D/g, "").length < 10)
      e.phone = "Enter a 10-digit contact number.";
    return e;
  }

  function onBlur(field: keyof Errors) {
    const e = validate();
    setErrors((prev) => ({ ...prev, [field]: e[field] }));
  }

  /** toggling a table from the picker also clears visible form errors */
  function pick(stall: Stall, state: StallState) {
    setErrors({});
    onTogglePick(stall, state);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const e = validate();
    setErrors(e);
    const first = (
      ["name", "firmName", "product", "phone", "email"] as const
    ).find((k) => e[k]);
    if (first) {
      document.getElementById(`f-${first}`)?.focus();
      return;
    }
    if (busy) return;
    if (picked.length === 0) {
      setNotice("Pick at least one table.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventSlug,
          stallCodes: picked.map((s) => s.id),
          name: form.name.trim(),
          firmName: form.firmName.trim(),
          product: form.product.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          paymentMode,
        }),
      });
      if (res.status === 409) {
        const data = (await res.json().catch(() => null)) as {
          stalls?: string[];
        } | null;
        const contested = new Set(data?.stalls ?? []);
        picked
          .filter((s) => contested.has(s.id))
          .forEach((s) => onRemove(s.id));
        setNotice(
          contested.size > 0
            ? `${[...contested].join(", ")} ${
                contested.size === 1 ? "was" : "were"
              } just taken. Adjust and try again.`
            : "Those tables were just taken — pick different ones.",
        );
        return;
      }
      if (!res.ok) {
        setNotice("Couldn't hold those tables. Please try again.");
        return;
      }
      const data = (await res.json()) as { reference: string };
      onSubmitted();
      router.push(`/booking/${data.reference}`);
    } catch {
      setNotice("Network error — your details weren't saved. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center sm:justify-center sm:p-4">
      <div
        aria-label="Close"
        tabIndex={-1}
        onClick={onCancel}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="relative z-10 max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-xl pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
          <div className="min-w-0">
            <h2 id="confirm-title" className="text-lg font-bold text-white">
              {title}
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">
              {pickedLabels} · {rupees(holdAmount)}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        <form onSubmit={submit} noValidate className="p-6">
          {/* table picker */}
          <fieldset className="mb-4">
            <legend className="mb-2 text-xs font-semibold text-slate-700">
              Your tables
            </legend>
            <div
              className={`flex flex-wrap gap-2 ${
                isHall ? "max-h-40 overflow-y-auto pr-1" : ""
              }`}
            >
              {stalls.map((s) => {
                const state = liveStates[s.id] ?? "available";
                const on = picked.some((p) => p.id === s.id);
                const clickable = state === "available" || on;
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={!clickable}
                    onClick={() => pick(s, state)}
                    aria-pressed={on}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed ${
                      on
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                        : state === "booked"
                          ? "border-green-200 bg-green-50 text-green-700"
                          : state === "pending"
                            ? "border-slate-200 bg-white text-slate-500"
                            : "border-blue-200 bg-blue-50 text-blue-700 hover:border-blue-400"
                    }`}
                  >
                    {s.label} · {s.tables}{" "}
                    {s.tables > 1 ? "tables" : "table"} ·{" "}
                    {unitSizeLabel(s.tables)}
                    {on ? " ✓" : ""}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* pricing breakdown */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Total Payable
              </span>
              <span className="text-xl font-bold text-slate-900">
                {rupees(holdAmount)}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {pickedTables} table{pickedTables === 1 ? "" : "s"} · pay now{" "}
              {rupees(holdAmount)}
              {paymentMode === "full"
                ? ""
                : " (advance — remaining balance payable before the exhibition)"}
            </p>

            {hold && (
              <div className="mt-2.5 border-t border-slate-200 pt-2.5">
                <Countdown expiresAt={hold.expiresAt} onExpire={onExpire} />
              </div>
            )}
          </div>

          {/* exhibitor details */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field
              id="f-name"
              label="Exhibitor Name"
              value={form.name}
              error={errors.name}
              autoComplete="name"
              placeholder="Full name"
              onChange={(v) => setForm((f) => ({ ...f, name: v }))}
              onBlur={() => onBlur("name")}
            />
            <Field
              id="f-firmName"
              label="Firm / Company Name"
              value={form.firmName}
              error={errors.firmName}
              autoComplete="organization"
              placeholder="Your firm"
              onChange={(v) => setForm((f) => ({ ...f, firmName: v }))}
              onBlur={() => onBlur("firmName")}
            />
            <div className="sm:col-span-2">
              <Field
                id="f-product"
                label="Product / Category Exhibited"
                value={form.product}
                error={errors.product}
                placeholder="e.g. Handloom textiles, jewellery, software"
                onChange={(v) => setForm((f) => ({ ...f, product: v }))}
                onBlur={() => onBlur("product")}
              />
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="f-paymentMode"
                className="block text-xs font-semibold text-slate-700"
              >
                Payment Mode
              </label>
              <select
                id="f-paymentMode"
                value={paymentMode}
                onChange={(e) =>
                  setPaymentMode(e.target.value as "advance" | "full")
                }
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-base outline-none transition-colors focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              >
                <option value="full">
                  Full Payment · ₹{total.toLocaleString("en-IN")}
                </option>
                <option value="advance">
                  Advance Payment · ₹{advanceAmount.toLocaleString("en-IN")}
                </option>
              </select>
              <p className="mt-0.5 text-[11px] text-slate-500">
                The QR will show the selected amount — ₹
                {holdAmount.toLocaleString("en-IN")}.
              </p>
            </div>
            <Field
              id="f-phone"
              label="Contact Number"
              type="tel"
              inputMode="tel"
              value={form.phone}
              error={errors.phone}
              autoComplete="tel"
              placeholder="10-digit mobile"
              onChange={(v) => setForm((f) => ({ ...f, phone: v }))}
              onBlur={() => onBlur("phone")}
            />
            <Field
              id="f-email"
              label="Email"
              type="email"
              inputMode="email"
              value={form.email}
              error={errors.email}
              autoComplete="email"
              optional
              placeholder="For the receipt"
              onChange={(v) => setForm((f) => ({ ...f, email: v }))}
              onBlur={() => onBlur("email")}
            />
          </div>

          {notice && (
            <p
              role="alert"
              className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            >
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || picked.length === 0}
            aria-busy={busy}
            className="mt-5 w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            {busy ? "Processing…" : `Confirm & Pay ${rupees(holdAmount)} →`}
          </button>
          <p className="mt-2 text-center text-xs text-slate-500">
            Tables are held for 15 minutes once you proceed.
          </p>

          {/* ——— manya exhibitions contact ——— */}
          <div className="mt-6">
            <OrganizerContact />
          </div>
        </form>
      </div>
    </div>
  );
}
