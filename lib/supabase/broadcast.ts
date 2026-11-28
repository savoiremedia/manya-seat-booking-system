import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Server→client stall/booking change notifications over a public broadcast
 *  channel. The payload carries no data — subscribers re-fetch what they're
 *  allowed to see. Works for anonymous subscribers, unlike postgres_changes
 *  on this project (Realtime Authorization blocks anon, and `bookings` must
 *  never be published: names/phones/emails). */
let cached: SupabaseClient | null = null;
function service(): SupabaseClient {
  if (!cached) {
    cached = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SECRET_KEY!,
    );
  }
  return cached;
}

/** Fire-and-forget: a failed broadcast must never fail the API call. */
export async function broadcastStallChange(eventId: string): Promise<void> {
  try {
    const ch = service().channel(`stalls:${eventId}`, {
      config: { broadcast: { ack: false } },
    });
    await ch.send({
      type: "broadcast",
      event: "changed",
      payload: { at: Date.now() },
    });
    void service().removeChannel(ch);
  } catch {
    /* the stall map also refreshes on load + expiry ticks */
  }
}

/** Tell admin screens to re-pull the review queue. Payload is empty. */
export async function broadcastAdminQueue(): Promise<void> {
  try {
    const ch = service().channel("admin:bookings", {
      config: { broadcast: { ack: false } },
    });
    await ch.send({
      type: "broadcast",
      event: "changed",
      payload: { at: Date.now() },
    });
    void service().removeChannel(ch);
  } catch {
    /* queue also refreshes on mount and after every decision */
  }
}
