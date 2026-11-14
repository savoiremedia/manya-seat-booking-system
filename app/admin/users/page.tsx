"use client";

import { useEffect, useMemo, useState } from "react";
import { AdminChrome } from "@/components/admin-chrome";
import { browser } from "@/lib/supabase/client";
import { seatsOf, type BookingRow } from "@/lib/db";
import type { BookingStatus } from "@/lib/types";
import { BookingStats } from "../_components/booking-stats";
import { BookingFilters } from "../_components/booking-filters";
import { BookingsTable } from "../_components/bookings-table";

const SELECT =
  "*, event:event_id(slug, name, date), booking_seats(seat:seat_id(code, label, row))";

export default function AdminUsersPage() {
  const [rows, setRows] = useState<BookingRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | BookingStatus>("all");
  const [copied, setCopied] = useState<string | null>(null);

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

  // clear the "copied" tick after a moment
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 1800);
    return () => clearTimeout(t);
  }, [copied]);

  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      (rows ?? []).filter((b) => {
        if (filter !== "all" && b.status !== filter) return false;
        if (!q) return true;
        const hay = [
          b.name,
          b.phone,
          b.email ?? "",
          b.reference,
          b.event?.name ?? "",
          ...seatsOf(b).map((s) => s.label ?? ""),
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

  return (
    <AdminChrome
      title="All bookings"
      subtitle="Open a confirmed receipt to print it, or copy its link to share on WhatsApp or SMS."
    >
      <BookingStats rows={rows} />

      <BookingFilters
        query={query}
        filter={filter}
        onQuery={setQuery}
        onFilter={setFilter}
      />

      {failed && (
        <div className="mt-6 rounded-3xl border border-alarm px-6 py-10 text-center">
          <p role="alert" className="text-alarm">
            Couldn&apos;t load the bookings — check your connection.
          </p>
        </div>
      )}

      {!failed && rows === null && (
        <div
          className="mt-6 h-64 w-full animate-pulse rounded-3xl bg-tint"
          role="status"
          aria-label="Loading bookings"
        />
      )}

      {!failed && rows !== null && (
        <BookingsTable
          rows={visible}
          total={rows.length}
          filtered={q !== "" || filter !== "all"}
          copied={copied}
          onCopy={(ref) => void copyLink(ref)}
          onClear={() => {
            setQuery("");
            setFilter("all");
          }}
        />
      )}
    </AdminChrome>
  );
}
