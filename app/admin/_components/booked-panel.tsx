"use client";

import Link from "next/link";

export type Booked = { reference: string; receiptNo: string | null };

export function BookedPanel({
  done,
  onReset,
}: {
  done: Booked;
  onReset: () => void;
}) {
  return (
    <div
      role="status"
      className="mt-8 rounded-3xl border border-book bg-surface p-5 shadow-lift"
    >
      <p className="label-mono text-book">Booked &amp; confirmed</p>
      <p className="mt-2 text-lg font-medium">
        Receipt {done.receiptNo} ·{" "}
        <span className="tabular">{done.reference}</span>
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link
          href={`/receipt/${done.reference}`}
          className="label-mono rounded-full bg-ink px-5 py-3 text-paper transition-all duration-fast ease-ledger hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          Open &amp; print receipt →
        </Link>
        <button
          type="button"
          onClick={onReset}
          className="label-mono rounded-full border border-rule2 px-5 py-3 text-ink2 transition-colors duration-fast hover:border-ink hover:text-ink"
        >
          Book another table
        </button>
      </div>
    </div>
  );
}
