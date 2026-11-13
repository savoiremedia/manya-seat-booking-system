import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** Service-role client. Server-only: bypasses RLS, never ship to the browser. */
let cached: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (!cached) {
    cached = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SECRET_KEY!,
      {
        auth: { persistSession: false, autoRefreshToken: false },
      },
    );
  }
  return cached;
}

/** Cookie-backed client acting as the signed-in admin (for auth checks). */
export async function authClient() {
  const store = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (all) => {
          try {
            all.forEach(({ name, value, options }) =>
              store.set(name, value, options),
            );
          } catch {
            /* called from a Server Component — ignore, middleware refreshes */
          }
        },
      },
    },
  );
}

/** True when a valid admin session cookie is present. */
export async function isAdmin(): Promise<boolean> {
  try {
    const client = await authClient();
    const { data } = await client.auth.getUser();
    return !!data.user;
  } catch {
    return false;
  }
}
