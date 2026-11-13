import { createBrowserClient } from "@supabase/ssr";

/** Anon browser client — reads the public catalog and carries the admin
 *  session for realtime + admin queries. Writes never go through it (RLS). */
let cached: ReturnType<typeof createBrowserClient> | null = null;

export function browser() {
  if (!cached) {
    cached = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    );
  }
  return cached;
}
