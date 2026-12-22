"use client";

import { useCallback, useEffect, useState } from "react";
import { browser } from "@/lib/supabase/client";
import { toBooking, stallsOf, type BookingRow } from "@/lib/db";
import type { Booking } from "@/lib/types";

const QUEUE_SELECT =
  "*, event:event_id(name), booking_stalls(stall:stall_id(label)), booking_event2stall(stall:event2stall_id(label))";

export interface QueueRow extends Booking {
  stallLabel: string;
  eventName: string;
}

/** Admin session (RLS: authenticated reads bookings) + live queue. */
export function useQueue() {
  const [rows, setRows] = useState<QueueRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await browser()
      .from("bookings")
      .select(QUEUE_SELECT)
      .order("created_at", { ascending: false });
    if (error || !data) {
      setFailed(true);
      return;
    }
    setFailed(false);
    setRows(
      (data as unknown as BookingRow[]).map((r) => ({
        ...toBooking(r),
        stallLabel:
          stallsOf(r)
            .map((s) => s.label)
            .filter(Boolean)
            .join(", ") || "—",
        eventName: r.event?.name ?? "—",
      })),
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const channel = browser()
      .channel("admin:bookings")
      .on("broadcast", { event: "changed" }, () => {
        void load();
      })
      .subscribe();
    return () => {
      void browser().removeChannel(channel);
    };
  }, [load]);

  return { rows, failed, reload: load };
}
