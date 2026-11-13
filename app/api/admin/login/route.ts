import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

/**
 * Admin sign-in: validates the form password against ADMIN_PASS, then
 * exchanges ADMIN_EMAIL + password for a real Supabase Auth session
 * (httpOnly cookies via @supabase/ssr).
 */
export async function POST(req: Request) {
  let body: { password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }

  const password = body.password ?? "";
  const email = process.env.ADMIN_EMAIL;
  const expected = process.env.ADMIN_PASS;
  if (!email || !expected || password !== expected) {
    return NextResponse.json({ error: "bad_credentials" }, { status: 401 });
  }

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
            /* route handler — safe to set */
          }
        },
      },
    },
  );

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return NextResponse.json({ error: "auth_failed" }, { status: 401 });
  }

  return NextResponse.json({ ok: true });
}
