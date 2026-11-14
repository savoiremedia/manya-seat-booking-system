"use client";

import { Suspense } from "react";
import { AdminChrome } from "@/components/admin-chrome";
import { SeatChart } from "../_components/seat-chart";

export default function AdminSeatsPage() {
  return (
    <AdminChrome title="Seat chart" subtitle="Live status of every seat, per event.">
      <Suspense
        fallback={
          <div
            className="mt-6 h-64 w-full animate-pulse rounded-3xl bg-tint"
            role="status"
            aria-label="Loading seat chart"
          />
        }
      >
        <SeatChart />
      </Suspense>
    </AdminChrome>
  );
}
