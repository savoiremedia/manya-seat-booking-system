"use client";

import { createColumnHelper, type Column } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { rupees, shortTime } from "@/lib/format";
import { stallsOf, type BookingRow } from "@/lib/db";
import type { BookingStatus } from "@/lib/types";
import type { DataTableFeatures } from "./data-table-features";

const columnHelper = createColumnHelper<DataTableFeatures, BookingRow>();

const STATUS_LABEL: Record<BookingStatus, string> = {
  held: "Held",
  pending_review: "Under review",
  approved: "Confirmed",
  rejected: "Not matched",
  expired: "Expired",
};

/** Small uppercase sort toggle in the column header (aria-sort lives on the th). */
function SortHeader<TValue>({
  column,
  title,
  right = false,
}: {
  column: Column<DataTableFeatures, BookingRow, TValue>;
  title: string;
  right?: boolean;
}) {
  if (!column.getCanSort()) {
    return <span>{title}</span>;
  }
  const sorted = column.getIsSorted();
  const button = (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => column.toggleSorting(sorted === "asc")}
      className="label-mono -ml-2.5 gap-1.5 font-normal text-muted-foreground transition-colors hover:text-foreground"
    >
      {title}
      {sorted === "asc" ? (
        <ArrowUp aria-hidden />
      ) : sorted === "desc" ? (
        <ArrowDown aria-hidden />
      ) : (
        <ArrowUpDown aria-hidden className="opacity-50" />
      )}
    </Button>
  );
  return right ? <div className="flex justify-end">{button}</div> : button;
}

export function createColumns({
  copied,
  onCopy,
}: {
  copied: string | null;
  onCopy: (reference: string) => void;
}) {
  return columnHelper.columns([
    columnHelper.accessor("created_at", {
      header: ({ column }) => <SortHeader column={column} title="Booked" />,
      sortFn: "alphanumeric",
      cell: ({ getValue }) => (
        <span className="tabular text-muted-foreground">
          {shortTime(Date.parse(getValue()))}
        </span>
      ),
    }),
    columnHelper.display({
      id: "attendee",
      header: "Attendee",
      enableSorting: false,
      cell: ({ row }) => {
        const b = row.original;
        return (
          <div className="min-w-36">
            <p className="font-medium">{b.name || "—"}</p>
            <p className="tabular mt-0.5 text-sm text-muted-foreground">
              {b.phone || "—"}
            </p>
            {b.email && (
              <p className="mt-0.5 max-w-44 truncate text-sm text-muted-foreground">
                {b.email}
              </p>
            )}
          </div>
        );
      },
    }),
    columnHelper.display({
      id: "event",
      header: "Event · Table",
      enableSorting: false,
      cell: ({ row }) => {
        const b = row.original;
        const tables = stallsOf(b)
          .map((s) => s.code)
          .filter(Boolean)
          .join(", ");
        return (
          <div className="min-w-40">
            <p>{b.event?.name ?? "—"}</p>
            {tables && (
              <p className="label-mono mt-1 text-muted-foreground">{tables}</p>
            )}
          </div>
        );
      },
    }),
    columnHelper.accessor((b) => b.amount ?? 0, {
      id: "amount",
      header: ({ column }) => (
        <SortHeader column={column} title="Amount" right />
      ),
      sortFn: "basic",
      cell: ({ getValue }) => (
        <p className="tabular text-right font-medium">{rupees(getValue())}</p>
      ),
    }),
    columnHelper.display({
      id: "status",
      header: "Status",
      enableSorting: false,
      cell: ({ row }) => {
        const b = row.original;
        return (
          <div className="min-w-36">
            <span className="label-mono inline-block rounded-full border border-border bg-muted px-2.5 py-1 text-foreground/75">
              {STATUS_LABEL[b.status]}
            </span>
            <p className="tabular mt-1.5 text-xs text-muted-foreground">
              {b.reference}
            </p>
          </div>
        );
      },
    }),
    columnHelper.display({
      id: "receipt",
      header: "Receipt",
      enableSorting: false,
      cell: ({ row }) => {
        const b = row.original;
        if (b.status !== "approved") {
          return <span className="text-muted-foreground">—</span>;
        }
        return (
          <div className="flex flex-col items-start gap-1.5">
            <Link
              href={`/receipt/${b.reference}`}
              target="_blank"
              rel="noopener noreferrer"
              className="label-mono rounded-full border border-foreground px-3 py-1.5 text-foreground transition-colors duration-fast hover:bg-primary hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            >
              Open &amp; print
            </Link>
            <button
              type="button"
              onClick={() => onCopy(b.reference)}
              className="text-sm text-muted-foreground underline decoration-border underline-offset-4 transition-colors duration-fast hover:text-foreground"
            >
              {copied === b.reference ? "Copied ✓" : "Copy link"}
            </button>
          </div>
        );
      },
    }),
  ]);
}
