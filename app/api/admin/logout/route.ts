import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

/** End the Supabase Auth admin session (clears the ssr cookies). */
export async function POST() {
  const store = await cookies();
  const supabase = createServerClient(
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
            /* ignore */
          }
        },
      },
    },
  );
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
