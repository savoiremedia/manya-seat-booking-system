"use client";

import type { FormEvent } from "react";
import type { EventRow } from "@/lib/db";
import { rupees } from "@/lib/format";
import type { Stall } from "@/lib/types";

export type BookForm = {
  name: string;
  phone: string;
  email: string;
  firmName: string;
  product: string;
};
export type BookErrors = {
  name?: string;
  phone?: string;
  email?: string;
  firmName?: string;
  product?: string;
};

export function BookingForm({
  ev,
  selected,
  form,
  errors,
  busy,
  notice,
  total: totalProp,
  onField,
  onSubmit,
}: {
  ev: EventRow;
  selected: Stall[];
  form: BookForm;
  errors: BookErrors;
  busy: boolean;
  notice: string | null;
  total?: number;
  onField: (field: keyof BookForm, value: string) => void;
  onSubmit: (e: FormEvent) => void;
}) {
  const total = totalProp ?? selected.reduce((sum, s) => sum + s.price, 0);

  return (
    <form
      onSubmit={onSubmit}
      className="mt-10 rounded-3xl border border-rule2 bg-surface p-5 shadow-lift sm:p-6"
    >
      <p className="label-mono text-ink3">3 · Details for {ev.name}</p>
      <ul className="mt-2.5 grid gap-2">
        {selected.map((s) => (
          <li
            key={s.id}
            className="flex items-baseline justify-between gap-3 border-b border-rule py-2 text-sm"
          >
            <span className="label-mono text-ink">{s.label}</span>
            <span className="tabular text-ink2">{rupees(s.price)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-baseline justify-between">
        <span className="label-mono tabular text-ink3">
          {selected.reduce((n, s) => n + s.tables, 0)} tables picked
        </span>
        <span className="tabular text-lg font-semibold">{rupees(total)}</span>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="a-name" className="label-mono block text-ink2">
            Exhibitor Name
          </label>
          <input
            id="a-name"
            type="text"
            autoComplete="name"
            value={form.name}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? "a-name-err" : undefined}
            onChange={(e) => onField("name", e.target.value)}
            className={`mt-1.5 w-full rounded-lg border bg-paper px-3.5 py-2.5 outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp ${
              errors.name ? "border-alarm" : "border-rule2"
            }`}
          />
          <div className="mt-1 min-h-4">
            {errors.name && (
              <p id="a-name-err" className="text-xs text-alarm">
                {errors.name}
              </p>
            )}
          </div>
        </div>
        <div>
          <label htmlFor="a-firmName" className="label-mono block text-ink2">
            Firm / Company Name
          </label>
          <input
            id="a-firmName"
            type="text"
            autoComplete="organization"
            value={form.firmName}
            aria-invalid={!!errors.firmName}
            aria-describedby={errors.firmName ? "a-firmName-err" : undefined}
            onChange={(e) => onField("firmName", e.target.value)}
            className={`mt-1.5 w-full rounded-lg border bg-paper px-3.5 py-2.5 outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp ${
              errors.firmName ? "border-alarm" : "border-rule2"
            }`}
          />
          <div className="mt-1 min-h-4">
            {errors.firmName && (
              <p id="a-firmName-err" className="text-xs text-alarm">
                {errors.firmName}
              </p>
            )}
          </div>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="a-product" className="label-mono block text-ink2">
            Product / Category Exhibited
          </label>
          <input
            id="a-product"
            type="text"
            value={form.product}
            aria-invalid={!!errors.product}
            aria-describedby={errors.product ? "a-product-err" : undefined}
            onChange={(e) => onField("product", e.target.value)}
            placeholder="e.g. Handloom textiles, jewellery, software"
            className={`mt-1.5 w-full rounded-lg border bg-paper px-3.5 py-2.5 outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp ${
              errors.product ? "border-alarm" : "border-rule2"
            }`}
          />
          <div className="mt-1 min-h-4">
            {errors.product && (
              <p id="a-product-err" className="text-xs text-alarm">
                {errors.product}
              </p>
            )}
          </div>
        </div>
        <div>
          <label htmlFor="a-phone" className="label-mono block text-ink2">
            Contact Number
          </label>
          <input
            id="a-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={form.phone}
            aria-invalid={!!errors.phone}
            aria-describedby={errors.phone ? "a-phone-err" : undefined}
            onChange={(e) => onField("phone", e.target.value)}
            placeholder="+91 98123 45678"
            className={`mt-1.5 w-full rounded-lg border bg-paper px-3.5 py-2.5 outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp ${
              errors.phone ? "border-alarm" : "border-rule2"
            }`}
          />
          <div className="mt-1 min-h-4">
            {errors.phone && (
              <p id="a-phone-err" className="text-xs text-alarm">
                {errors.phone}
              </p>
            )}
          </div>
        </div>
        <div>
          <label htmlFor="a-email" className="label-mono block text-ink2">
            Email (optional)
          </label>
          <input
            id="a-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={form.email}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? "a-email-err" : undefined}
            onChange={(e) => onField("email", e.target.value)}
            placeholder="name@example.com"
            className={`mt-1.5 w-full rounded-lg border bg-paper px-3.5 py-2.5 outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp ${
              errors.email ? "border-alarm" : "border-rule2"
            }`}
          />
          <div className="mt-1 min-h-4">
            {errors.email && (
              <p id="a-email-err" className="text-xs text-alarm">
                {errors.email}
              </p>
            )}
          </div>
        </div>
      </div>

      {notice && (
        <p role="alert" className="mt-3 text-sm text-alarm">
          {notice}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        aria-busy={busy}
        className="label-mono cursor-pointer mt-5 w-full rounded-full bg-ink px-6 py-3.5 text-paper transition-all duration-fast ease-ledger hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:translate-y-px disabled:opacity-60"
      >
        {busy ? "Booking…" : `Book & issue receipt · ${rupees(total)}`}
      </button>
    </form>
  );
}
