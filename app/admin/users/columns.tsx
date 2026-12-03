"use client";

import { createColumnHelper, type Column } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { rupees, shortTime } from "@/lib/format";
import { stallsOf, type BookingRow } from "@/lib/db";
import type { BookingStatus } from "@/lib/types";
import type { DataTableFeatures } from "./data-table-features";
import { ProofThumb } from "./proof-thumb";
import {
  AmountCell,
  ReleaseButton,
  RemainingCell,
  TextCell,
  type RemainingState,
} from "./booking-actions";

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

/** Admin-editable attendee fields (see PATCH /api/admin/bookings/[id]). */
export type DetailsPatch = Partial<{
  name: string;
  phone: string;
  firm_name: string | null;
  product: string | null;
}>;

export function createColumns({
  copied,
  onCopy,
  remaining,
  onTogglePaid,
  onRelease,
  onSetAmount,
  onSetDetails,
}: {
  copied: string | null;
  onCopy: (reference: string) => void;
  remaining: Record<string, RemainingState>;
  onTogglePaid: (reference: string, next: boolean) => Promise<void>;
  onRelease: (reference: string) => Promise<void>;
  onSetAmount: (reference: string, amount: number) => Promise<void>;
  onSetDetails: (reference: string, patch: DetailsPatch) => Promise<void>;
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
            <TextCell
              value={b.name}
              label="name"
              maxLength={120}
              className="font-medium"
              validate={(v) => (v ? null : "Enter the exhibitor name.")}
              onSave={(v) => onSetDetails(b.reference, { name: v })}
            />
            <div className="mt-0.5">
              <TextCell
                value={b.phone}
                label="number"
                type="tel"
                maxLength={15}
                className="tabular text-sm text-muted-foreground"
                validate={(v) =>
                  v.replace(/\D/g, "").length >= 10
                    ? null
                    : "Enter a 10-digit contact number."
                }
                onSave={(v) => onSetDetails(b.reference, { phone: v })}
              />
            </div>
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
      id: "firm_name",
      header: "Firm name",
      enableSorting: false,
      cell: ({ row }) => {
        const b = row.original;
        return (
          <div className="min-w-36">
            <TextCell
              value={b.firm_name}
              label="firm name"
              maxLength={160}
              className="font-medium"
              onSave={(v) => onSetDetails(b.reference, { firm_name: v || null })}
            />
          </div>
        );
      },
    }),

    columnHelper.display({
      id: "product",
      header: "Product",
      enableSorting: false,
      cell: ({ row }) => {
        const b = row.original;
        return (
          <div className="min-w-36">
            <TextCell
              value={b.product}
              label="product"
              maxLength={160}
              className="font-medium"
              onSave={(v) => onSetDetails(b.reference, { product: v || null })}
            />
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
        const stalls = stallsOf(b);
        const tables = stalls
          .map((s) => {
            const label = s.label?.trim();
            const count = s.tables ?? 1;
            return label ? `${label} · ${count}T` : null;
          })
          .filter(Boolean)
          .join(", ");
        return (
          <div className="min-w-40">
            <p>{b.event?.name ?? "—"}</p>
            {tables ? (
              <p className="label-mono mt-1 text-muted-foreground">{tables}</p>
            ) : (
              <p className="label-mono mt-1 text-muted-foreground">—</p>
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
      cell: ({ row, getValue }) => (
        <AmountCell
          value={getValue()}
          onSave={(n) => onSetAmount(row.original.reference, n)}
        />
      ),
    }),
    columnHelper.display({
      id: "status",
      header: "Status",
      enableSorting: false,
      cell: ({ row }) => {
        const b = row.original;
        const released = b.decision_note?.startsWith("[released]") ?? false;
        return (
          <div className="min-w-36">
            <span className="label-mono inline-block rounded-full border border-border bg-muted px-2.5 py-1 text-foreground/75">
              {released ? "Released" : STATUS_LABEL[b.status]}
            </span>
            <p className="tabular mt-1.5 text-xs text-muted-foreground">
              {b.reference}
            </p>
          </div>
        );
      },
    }),
    columnHelper.display({
      id: "proof",
      header: "Proof",
      enableSorting: false,
      cell: ({ row }) => {
        const b = row.original;
        return (
          <ProofThumb
            reference={b.reference}
            path={b.screenshot_path}
            name={b.name}
          />
        );
      },
    }),
    columnHelper.display({
      id: "receipt",
      header: "Receipt",
      enableSorting: false,
      cell: ({ row }) => {
        const b = row.original;
        if (b.status === "approved" && b.receipt_no) {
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
        }
        if (b.status === "held" || b.status === "pending_review") {
          /* no receipt yet — still surface how much the customer paid (advance etc.) */
          return (
            <div className="min-w-36">
              <p className="text-sm text-muted-foreground">No receipt yet.</p>
              <p className="tabular mt-1.5 text-sm">
                Paid <span className="font-medium">{rupees(b.amount)}</span>
              </p>
            </div>
          );
        }
        return <span className="text-muted-foreground">—</span>;
      },
    }),
    columnHelper.display({
      id: "remaining",
      header: "Remaining",
      enableSorting: false,
      cell: ({ row }) => (
        <RemainingCell
          reference={row.original.reference}
          state={remaining[row.original.reference]}
          onToggle={onTogglePaid}
        />
      ),
    }),
    columnHelper.display({
      id: "action",
      header: "Action",
      enableSorting: false,
      cell: ({ row }) => {
        const b = row.original;
        const active =
          b.status === "held" ||
          b.status === "pending_review" ||
          b.status === "approved";
        if (!active) return <span className="text-muted-foreground">—</span>;
        return <ReleaseButton onRelease={() => onRelease(b.reference)} />;
      },
    }),
  ]);
}
