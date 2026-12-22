"use client";

import { useEffect, useState, useCallback } from "react";
import { browser } from "./supabase/client";
import { deriveStallStates, type StallRow, type StallTable } from "./db";
import type { StallState } from "./types";

const STALL_COLS =
  "id, event_id, code, row, label, price, size, zone, status, hold_expires_at, tables";

/**
 * Live stall rows for one event: server-rendered rows + a public broadcast
 * channel (`stalls:<eventDbId>`) that the API routes ping after every stall
 * mutation. On a ping we re-fetch the stalls through the anon RLS read —
 * the payload itself carries no data. Re-renders every second while a hold
 * has a countdown so expired holds flip back to white without a ping.
 *
 * (postgres_changes is not usable here: this Supabase project enforces
 * Realtime Authorization, which blocks anonymous subscribers entirely.)
 */
export function useStallRows(
  eventDbId: string,
  initial: StallRow[],
  table: StallTable = "stalls",
): { states: Record<string, StallState> } {
  const [rows, setRows] = useState<Record<string, StallRow>>(() =>
    Object.fromEntries(initial.map((r) => [r.code, r])),
  );
  const [now, setNow] = useState(() => Date.now());

  // re-sync if the caller swaps the event (initial identity changes)
  useEffect(() => {
    setRows(Object.fromEntries(initial.map((r) => [r.code, r])));
  }, [initial]);

  const refetch = useCallback(async () => {
    if (!eventDbId) return;
    const { data } = await browser()
      .from(table)
      .select(STALL_COLS)
      .eq("event_id", eventDbId);
    if (data) {
      setRows(
        Object.fromEntries(
          (data as unknown as StallRow[]).map((r) => [r.code, r]),
        ),
      );
    }
  }, [eventDbId, table]);

  useEffect(() => {
    if (!eventDbId) return; // no event selected yet — nothing to subscribe to
    const channel = browser()
      .channel(`stalls:${eventDbId}`)
      .on("broadcast", { event: "changed" }, () => {
        void refetch();
      })
      .subscribe();
    return () => {
      void browser().removeChannel(channel);
    };
  }, [eventDbId, refetch]);

  const ticking = Object.values(rows).some(
    (r) => r.status === "held" && r.hold_expires_at,
  );
  useEffect(() => {
    if (!ticking) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ticking]);

  return { states: deriveStallStates(Object.values(rows), now) };
}
