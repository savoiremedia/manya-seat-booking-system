"use client";

import { CheckCircle2, Clock, IndianRupee, Inbox } from "lucide-react";
import { StatCard } from "@/components/admin-chrome";
import { rupees } from "@/lib/format";
import type { QueueRow } from "./use-queue";

/** Derived numbers the queue header and stats both read from. */
export function queueStats(rows: QueueRow[] | null) {
  const queue = (rows ?? []).filter((b) => b.status === "pending_review");
  const confirmedRows = (rows ?? []).filter((b) => b.status === "approved");
  const held = (rows ?? []).filter((b) => b.status === "held").length;
  const confirmed = confirmedRows.length;
  const revenue = confirmedRows.reduce((sum, b) => sum + (b.amount ?? 0), 0);
  return { queue, held, confirmed, revenue };
}

export function QueueStats({ rows }: { rows: QueueRow[] | null }) {
  const { queue, held, confirmed, revenue } = queueStats(rows);
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard
        icon={Inbox}
        label="Waiting review"
        value={rows === null ? "—" : String(queue.length)}
        tone="text-stamp"
      />
      <StatCard
        icon={Clock}
        label="Holds active"
        value={rows === null ? "—" : String(held)}
      />
      <StatCard
        icon={CheckCircle2}
        label="Confirmed"
        value={rows === null ? "—" : String(confirmed)}
        tone="text-book"
      />
      <StatCard
        icon={IndianRupee}
        label="Revenue"
        value={rows === null ? "—" : rupees(revenue)}
      />
    </div>
  );
}
