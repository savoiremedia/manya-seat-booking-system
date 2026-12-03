"use client";

import { useState } from "react";
import { rupees } from "@/lib/format";

/** Remaining-payment state, derived from Storage paths (no DB column). */
export type RemainingState = { uploaded: boolean; paid: boolean };

/** Inline editable amount cell — admin can correct the booking amount. */
export function AmountCell({
  value,
  onSave,
}: {
  value: number;
  onSave: (amount: number) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const n = Number(draft.replace(/[,\s]/g, ""));
    if (!Number.isInteger(n) || n < 1 || n > 10_000_000) {
      setError("Enter a whole ₹ amount between 1 and 1,00,00,000.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSave(n);
      setEditing(false);
    } catch {
      setError("Couldn't save — try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!editing) {
    return (
      <div className="flex items-center justify-end gap-1.5">
        <p className="tabular font-medium">{rupees(value)}</p>
        <button
          type="button"
          aria-label={`Edit amount ${rupees(value)}`}
          onClick={() => {
            setDraft(String(value));
            setError(null);
            setEditing(true);
          }}
          className="label-mono rounded border border-border px-1.5 py-0.5 text-xs text-muted-foreground transition-colors duration-fast hover:border-foreground hover:text-foreground"
        >
          Edit
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1">
        <input
          type="number"
          min={1}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void save();
            if (e.key === "Escape") setEditing(false);
          }}
          autoFocus
          aria-label="Booking amount in rupees"
          className="tabular w-24 rounded border border-border bg-card px-2 py-1 text-right text-sm focus:border-foreground focus:outline-none"
        />
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy}
          className="label-mono rounded-full bg-primary px-2.5 py-1 text-xs text-primary-foreground transition-colors duration-fast hover:opacity-90 disabled:opacity-60"
        >
          {busy ? "…" : "Save"}
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          disabled={busy}
          className="label-mono text-xs text-muted-foreground underline underline-offset-2 transition-colors duration-fast hover:text-foreground"
        >
          Cancel
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Inline editable text cell — same interaction as AmountCell, for the
 * text fields (name, phone, firm name, product).
 */
export function TextCell({
  value,
  label,
  type = "text",
  className = "",
  maxLength,
  validate,
  onSave,
}: {
  /** current stored value (null/empty renders as "—") */
  value: string | null;
  /** short name used in aria-labels and error copy, e.g. "firm name" */
  label: string;
  type?: "text" | "tel";
  /** classes for the read-only value */
  className?: string;
  maxLength?: number;
  /** extra client-side check — return an error message, or null */
  validate?: (draft: string) => string | null;
  onSave: (value: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const v = draft.trim();
    if (maxLength && v.length > maxLength) {
      setError(`${label} is too long (max ${maxLength} characters).`);
      return;
    }
    const problem = validate?.(v) ?? null;
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSave(v);
      setEditing(false);
    } catch {
      setError("Couldn't save — try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!editing) {
    return (
      <div className="flex items-center gap-1.5">
        <p className={className}>{value || "—"}</p>
        <button
          type="button"
          aria-label={`Edit ${label}`}
          onClick={() => {
            setDraft(value ?? "");
            setError(null);
            setEditing(true);
          }}
          className="label-mono rounded border border-border px-1.5 py-0.5 text-xs text-muted-foreground transition-colors duration-fast hover:border-foreground hover:text-foreground"
        >
          Edit
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex items-center gap-1">
        <input
          type={type}
          value={draft}
          maxLength={maxLength}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void save();
            if (e.key === "Escape") setEditing(false);
          }}
          autoFocus
          aria-label={`Edit ${label}`}
          className={`w-36 rounded border border-border bg-card px-2 py-1 text-sm focus:border-foreground focus:outline-none ${
            type === "tel" ? "tabular" : ""
          }`}
        />
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy}
          className="label-mono rounded-full bg-primary px-2.5 py-1 text-xs text-primary-foreground transition-colors duration-fast hover:opacity-90 disabled:opacity-60"
        >
          {busy ? "…" : "Save"}
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          disabled={busy}
          className="label-mono text-xs text-muted-foreground underline underline-offset-2 transition-colors duration-fast hover:text-foreground"
        >
          Cancel
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Remaining-payment cell: badge + view link + mark-paid / undo. */
export function RemainingCell({
  reference,
  state,
  onToggle,
}: {
  reference: string;
  state?: RemainingState;
  onToggle: (reference: string, next: boolean) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!state?.uploaded && !state?.paid) {
    return <span className="text-muted-foreground">—</span>;
  }

  async function toggle(next: boolean) {
    setBusy(true);
    setError(null);
    try {
      await onToggle(reference, next);
    } catch {
      setError("Failed — retry");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <span
        className={`label-mono rounded-full px-2.5 py-1 ${
          state.paid ? "bg-booktint text-book" : "bg-stamptint text-stamp"
        }`}
      >
        {state.paid ? "Paid ✓" : "Uploaded"}
      </span>
      <div className="flex items-center gap-2">
        {state.uploaded && (
          <a
            href={`/api/admin/bookings/${reference}/remaining?raw=1`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-muted-foreground underline decoration-border underline-offset-4 transition-colors duration-fast hover:text-foreground"
          >
            View
          </a>
        )}
        <button
          type="button"
          onClick={() => void toggle(!state.paid)}
          disabled={busy}
          className="text-xs text-muted-foreground underline decoration-border underline-offset-4 transition-colors duration-fast hover:text-foreground disabled:opacity-60"
        >
          {busy ? "…" : state.paid ? "Undo" : "Mark paid"}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Two-step confirm button: releases the booking and frees its tables. */
export function ReleaseButton({
  onRelease,
}: {
  onRelease: () => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      await onRelease();
      setConfirming(false);
    } catch {
      setError("Failed — retry");
    } finally {
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="label-mono rounded-full border border-destructive px-3 py-1.5 text-xs text-destructive transition-colors duration-fast hover:bg-destructive hover:text-destructive-foreground"
      >
        Release
      </button>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => void run()}
          disabled={busy}
          aria-busy={busy}
          className="label-mono rounded-full bg-destructive px-3 py-1.5 text-xs text-destructive-foreground transition-colors duration-fast hover:opacity-90 disabled:opacity-60"
        >
          {busy ? "Releasing…" : "Confirm release?"}
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          disabled={busy}
          className="label-mono text-xs text-muted-foreground underline underline-offset-2 transition-colors duration-fast hover:text-foreground"
        >
          Keep
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
