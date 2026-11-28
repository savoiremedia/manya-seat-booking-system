"use client";

import { Suspense } from "react";
import { AdminChrome } from "@/components/admin-chrome";
import { StallChart } from "../_components/seat-chart";

export default function AdminSeatsPage() {
  return (
    <AdminChrome title="Stall Chart" subtitle="Live status of every stall, per event.">
      <Suspense
        fallback={
          <div
            className="mt-6 h-64 w-full animate-pulse rounded-lg bg-muted "
            role="status"
            aria-label="Loading stall chart"
          />
        }
      >
        <StallChart />
      </Suspense>
    </AdminChrome>
  );
}
