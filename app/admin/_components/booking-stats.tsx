"use client";

import { CheckCircle2, Clock, IndianRupee, Receipt } from "lucide-react";
import { StatCard } from "@/components/admin-chrome";
import { rupees } from "@/lib/format";
import type { BookingRow } from "@/lib/db";

export function BookingStats({ rows }: { rows: BookingRow[] | null }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard
        icon={Receipt}
        label="Bookings"
        value={rows === null ? "—" : String(rows.length)}
      />
      <StatCard
        icon={CheckCircle2}
        label="Confirmed"
        value={rows === null ? "—" : String(rows.filter((b) => b.status === "approved").length)}
        tone="text-book"
      />
      <StatCard
        icon={Clock}
        label="Under review"
        value={rows === null ? "—" : String(rows.filter((b) => b.status === "pending_review").length)}
      />
      <StatCard
        icon={IndianRupee}
        label="Revenue"
        value={
          rows === null
            ? "—"
            : rupees(
                rows
                  .filter((b) => b.status === "approved")
                  .reduce((sum, b) => sum + (b.amount ?? 0), 0),
              )
        }
      />
    </div>
  );
}
