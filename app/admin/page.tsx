"use client";

import Link from "next/link";
import { useState } from "react";
import { AdminChrome } from "@/components/admin-chrome";
import { useQueue } from "./_components/use-queue";
import { QueueStats, queueStats } from "./_components/queue-stats";
import { QueueList } from "./_components/queue-list";
import { Detail } from "./_components/queue-detail";

export default function AdminPage() {
  const { rows, failed, reload } = useQueue();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { queue, confirmed } = queueStats(rows);
  const selected = queue.find((b) => b.id === selectedId) ?? queue[0] ?? null;

  return (
    <AdminChrome
      title="Verification queue"
      subtitle="Check the payment screenshot, then confirm or reject the booking."
      status={
        rows === null ? "Loading…" : `${queue.length} waiting · ${confirmed} confirmed`
      }
    >
      <QueueStats rows={rows} />

      {failed && rows === null && (
        <div className="mt-6 rounded-3xl border border-alarm px-6 py-10 text-center">
          <p role="alert" className="text-alarm">
            Couldn't load the queue — check your connection.
          </p>
          <button
            type="button"
            onClick={() => void reload()}
            className="label-mono mt-4 rounded-full border border-rule2 px-4 py-2 text-ink2 transition-colors duration-fast hover:border-ink hover:text-ink"
          >
            Try again
          </button>
        </div>
      )}

      {rows === null && !failed && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[18rem_1fr]">
          <div className="h-40 w-full animate-pulse rounded-3xl bg-tint" role="status" />
          <div className="h-80 w-full animate-pulse rounded-3xl bg-tint" />
          <span className="sr-only">Loading the verification queue…</span>
        </div>
      )}

      {rows !== null && queue.length === 0 && !failed && (
        <div className="mt-6 rounded-3xl border border-dashed border-rule2 px-6 py-16 text-center">
          <p className="font-heading text-2xl">All caught up.</p>
          <p className="mt-2 text-ink2">
            No screenshots waiting. New submissions appear here instantly.
          </p>
          <Link
            href="/admin/seats"
            className="label-mono mt-6 inline-block rounded-full border border-rule2 px-4 py-2 text-ink2 transition-colors duration-fast hover:border-ink hover:text-ink"
          >
            View the stall chart
          </Link>
        </div>
      )}

      {rows !== null && queue.length > 0 && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[18rem_1fr]">
          <QueueList
            items={queue}
            selectedId={selected?.id ?? null}
            onSelect={setSelectedId}
          />

          {selected ? (
            <Detail booking={selected} onDecided={() => void reload()} />
          ) : (
            <div className="rounded-3xl border border-dashed border-rule2 px-6 py-16 text-center text-ink2">
              Select a booking to review it.
            </div>
          )}
        </div>
      )}
    </AdminChrome>
  );
}
