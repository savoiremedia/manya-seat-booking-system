"use client";

import { useEffect, useMemo, useState } from "react";
import { AdminChrome } from "@/components/admin-chrome";
import { Input } from "@/components/ui/input";
import { browser } from "@/lib/supabase/client";
import { stallsOf, type BookingRow } from "@/lib/db";
import type { BookingStatus } from "@/lib/types";
import { BookingStats } from "../_components/booking-stats";
import { createColumns, type DetailsPatch } from "./columns";
import { DataTable } from "./data-table";
import type { RemainingState } from "./booking-actions";

const SELECT =
  "*, event:event_id(slug, name, date), booking_stalls(stall:stall_id(code, label, row, tables)), booking_event2stall(stall:event2stall_id(code, label, row, tables))";

const FILTERS: { key: "all" | BookingStatus; label: string }[] = [
  { key: "all", label: "All" },
  { key: "approved", label: "Confirmed" },
  { key: "pending_review", label: "Under review" },
  { key: "held", label: "Held" },
  { key: "rejected", label: "Not matched" },
  { key: "expired", label: "Expired" },
];

export default function AdminUsersPage() {
  const [rows, setRows] = useState<BookingRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | BookingStatus>("all");
  const [copied, setCopied] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<Record<string, RemainingState>>(
    {},
  );

  useEffect(() => {
    let stop = false;
    browser()
      .from("bookings")
      .select(SELECT)
      .order("created_at", { ascending: false })
      .then(({ data, error }: { data: unknown; error: { message: string } | null }) => {
        if (stop) return;
        if (error) {
          setFailed(true);
          return;
        }
        setRows((data as unknown as BookingRow[]) ?? []);
      })
      .catch(() => {
        if (!stop) setFailed(true);
      });
    return () => {
      stop = true;
    };
  }, []);

  // remaining-payment state (Storage-only) — one admin read on mount
  useEffect(() => {
    let stop = false;
    fetch("/api/admin/remaining")
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data: { uploaded: string[]; paid: string[] }) => {
        if (stop) return;
        const map: Record<string, RemainingState> = {};
        for (const ref of data.uploaded) map[ref] = { uploaded: true, paid: false };
        for (const ref of data.paid) {
          map[ref] = { uploaded: map[ref]?.uploaded ?? false, paid: true };
        }
        setRemaining(map);
      })
      .catch(() => {
        /* non-fatal — the Remaining column just shows "—" */
      });
    return () => {
      stop = true;
    };
  }, []);

  // clear the "copied" tick after a moment
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 1800);
    return () => clearTimeout(t);
  }, [copied]);

  // search + status are pre-filtered here; sorting + pagination live in the table
  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      (rows ?? []).filter((b) => {
        if (filter !== "all" && b.status !== filter) return false;
        if (!q) return true;
        const hay = [
          b.name,
          b.firm_name ?? "",
          b.product ?? "",
          b.phone,
          b.email ?? "",
          b.reference,
          b.event?.name ?? "",
          ...stallsOf(b).map((s) => s.label ?? ""),
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      }),
    [rows, filter, q],
  );

  async function copyLink(reference: string) {
    const url = `${window.location.origin}/receipt/${reference}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(reference);
    } catch {
      // clipboard blocked — fall back to a prompt-less noop; the link is visible
      window.prompt("Copy the receipt link:", url);
    }
  }

  /** Admin marks the balance received (or undoes it) — Storage marker file. */
  async function togglePaid(reference: string, next: boolean): Promise<void> {
    const res = await fetch(`/api/admin/bookings/${reference}/remaining`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: next ? "mark_paid" : "unmark" }),
    });
    if (!res.ok) throw new Error("mark_failed");
    setRemaining((m) => ({
      ...m,
      [reference]: { uploaded: m[reference]?.uploaded ?? false, paid: next },
    }));
  }

  /** Release the seat: stalls go back on sale, the booking row stays. */
  async function releaseBooking(reference: string): Promise<void> {
    const res = await fetch(`/api/admin/bookings/${reference}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "release" }),
    });
    const data = (await res.json().catch(() => ({}))) as { note?: string };
    if (!res.ok) throw new Error("release_failed");
    const note = data.note ?? "[released] Tables returned to the pool";
    setRows((rs) =>
      rs?.map((r) =>
        r.reference === reference
          ? {
              ...r,
              status: "rejected" as const,
              decision_note: note,
              decided_at: new Date().toISOString(),
            }
          : r,
      ) ?? null,
    );
  }

  /** Admin edits the booking amount. */
  async function saveAmount(reference: string, amount: number): Promise<void> {
    const res = await fetch(`/api/admin/bookings/${reference}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_amount", amount }),
    });
    if (!res.ok) throw new Error("amount_failed");
    setRows((rs) =>
      rs?.map((r) => (r.reference === reference ? { ...r, amount } : r)) ?? null,
    );
  }

  /** Admin edits attendee details (name, phone, firm, product). */
  async function saveDetails(reference: string, patch: DetailsPatch) {
    const res = await fetch(`/api/admin/bookings/${reference}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_details", ...patch }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      booking?: DetailsPatch;
    };
    if (!res.ok || !data.booking) throw new Error("details_failed");
    // merge the server-normalized values (phone digits, trimmed text, nulls)
    setRows((rs) =>
      rs?.map((r) => (r.reference === reference ? { ...r, ...data.booking } : r)) ?? null,
    );
  }

  const columns = createColumns({
    copied,
    onCopy: (ref) => void copyLink(ref),
    remaining,
    onTogglePaid: togglePaid,
    onRelease: releaseBooking,
    onSetAmount: saveAmount,
    onSetDetails: saveDetails,
  });

  async function clearAll() {
    if (clearing) return;
    setClearing(true);
    setClearError(null);
    try {
      const res = await fetch("/api/admin/bookings", { method: "DELETE" });
      if (!res.ok) {
        setClearError("Couldn't clear the bookings — try again.");
        return;
      }
      setConfirmClear(false);
      setRows([]);
      setQuery("");
      setFilter("all");
    } catch {
      setClearError(
        "Network error — the bookings couldn't be cleared. Try again.",
      );
    } finally {
      setClearing(false);
    }
  }

  return (
    <AdminChrome
      title="All bookings"
      subtitle="Open a confirmed receipt to print it, or copy its link to share on WhatsApp or SMS."
    >
      <BookingStats rows={rows} />

      <div className="mt-6 flex flex-col gap-3">
        <div>
          <label htmlFor="bq" className="sr-only">
            Search by name, phone, email, reference, event or table
          </label>
          <Input
            id="bq"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, firm, product, phone, reference, event or table"
            className="h-10 bg-card"
          />
        </div>
        <div
          role="group"
          aria-label="Filter by status"
          className="flex flex-wrap gap-2"
        >
          {FILTERS.map(({ key, label }) => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(key)}
                className={`label-mono rounded-full border px-3.5 py-1.5 transition-colors duration-fast focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                  active
                    ? "border-primary bg-primary font-medium text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {!failed && rows !== null && (
        <div className="mt-6 flex flex-col gap-3 rounded-lg border border-destructive bg-destructive/10 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="label-mono text-destructive">Danger zone</p>
            <p className="mt-1 text-sm text-ink2">
              Clear all bookings — every hold, review and confirmed booking is
              deleted and all tables go back on sale immediately.
            </p>
          </div>
          {confirmClear ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-destructive">
                ⚠ This permanently deletes ALL bookings and releases every
                table. This can&apos;t be undone.
              </span>
              <button
                type="button"
                onClick={() => void clearAll()}
                disabled={clearing}
                aria-busy={clearing}
                className="label-mono cursor-pointer rounded-full bg-destructive px-4 py-2 text-sm text-destructive-foreground transition-colors duration-fast hover:bg-ink disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-destructive focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                {clearing ? "Clearing…" : "Yes, clear all bookings"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmClear(false);
                  setClearError(null);
                }}
                className="label-mono text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                Keep bookings
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="label-mono shrink-0 rounded-full border border-destructive px-4 py-2 text-sm text-destructive transition-colors duration-fast hover:bg-destructive hover:text-destructive-foreground"
            >
              Clear all bookings
            </button>
          )}
          {clearError && (
            <p role="alert" className="text-xs text-destructive sm:basis-full">
              {clearError}
            </p>
          )}
        </div>
      )}

      {failed && (
        <div className="mt-6 rounded-lg border border-destructive px-6 py-10 text-center">
          <p role="alert" className="text-destructive">
            Couldn&apos;t load the bookings — check your connection.
          </p>
        </div>
      )}

      {!failed && rows === null && (
        <div
          className="mt-6 h-64 w-full animate-pulse rounded-lg bg-muted"
          role="status"
          aria-label="Loading bookings"
        />
      )}

      {!failed && rows !== null && (
        <>
          <p className="label-mono mt-6 text-muted-foreground" aria-live="polite">
            {visible.length} of {rows.length} booking{rows.length === 1 ? "" : "s"}
          </p>

          {visible.length === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-border px-6 py-16 text-center text-muted-foreground">
              {q !== "" || filter !== "all" ? (
                <>
                  <p className="font-medium text-foreground">Nothing matches.</p>
                  <p className="mt-2 text-sm">
                    Try a different name or number, or clear the filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setFilter("all");
                    }}
                    className="label-mono mt-5 rounded-full border border-border px-4 py-2 text-muted-foreground transition-colors duration-fast hover:border-foreground hover:text-foreground"
                  >
                    Clear search &amp; filter
                  </button>
                </>
              ) : (
                <p>No bookings yet — the first one will show up here.</p>
              )}
            </div>
          ) : (
            <div className="mt-4">
              <DataTable
                columns={columns}
                data={visible}
                defaultSorting={[{ id: "created_at", desc: true }]}
              />
            </div>
          )}
        </>
      )}
    </AdminChrome>
  );
}
