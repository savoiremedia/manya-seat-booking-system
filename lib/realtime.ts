"use client";

import { useEffect, useState, useCallback } from "react";
import { browser } from "./supabase/client";
import { deriveStates, type SeatRow } from "./db";
import type { SeatState } from "./types";

const SEAT_COLS =
  "id, event_id, code, row, label, price, status, hold_expires_at";

/**
 * Live seat rows for one event: server-rendered rows + a public broadcast
 * channel (`seats:<eventDbId>`) that the API routes ping after every seat
 * mutation. On a ping we re-fetch the seats through the anon RLS read —
 * the payload itself carries no data. Re-renders every second while a hold
 * has a countdown so expired holds flip back to white without a ping.
 *
 * (postgres_changes is not usable here: this Supabase project enforces
 * Realtime Authorization, which blocks anonymous subscribers entirely.)
 */
export function useSeatRows(
  eventDbId: string,
  initial: SeatRow[],
): { states: Record<string, SeatState> } {
  const [rows, setRows] = useState<Record<string, SeatRow>>(() =>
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
      .from("seats")
      .select(SEAT_COLS)
      .eq("event_id", eventDbId);
    if (data) {
      setRows(
        Object.fromEntries(
          (data as unknown as SeatRow[]).map((r) => [r.code, r]),
        ),
      );
    }
  }, [eventDbId]);

  useEffect(() => {
    if (!eventDbId) return; // no event selected yet — nothing to subscribe to
    const channel = browser()
      .channel(`seats:${eventDbId}`)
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

  return { states: deriveStates(Object.values(rows), now) };
}
