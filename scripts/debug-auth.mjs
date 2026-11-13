/* Debug: login → capture cookies → see what isAdmin() would do.
   Usage: node --env-file=.env scripts/debug-auth.mjs */
import { createServerClient } from "@supabase/ssr";

const B = "http://localhost:3210";

const res = await fetch(B + "/api/admin/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASS,
  }),
});
console.log("login status:", res.status);
const setCookies = res.headers.getSetCookie?.() ?? [];
for (const c of setCookies) {
  const [pair, ...attrs] = c.split(";").map((s) => s.trim());
  const eq = pair.indexOf("=");
  console.log(
    "  cookie:",
    pair.slice(0, eq),
    "| len",
    pair.length - eq - 1,
    "| attrs:",
    attrs.join(", "),
  );
}

const cookieHeader = setCookies.map((c) => c.split(";")[0]).join("; ");

const probe = await fetch(B + "/api/admin/bookings/BK-1003/proof", {
  headers: { Cookie: cookieHeader },
});
console.log("admin probe:", probe.status, await probe.text());

// Now mimic isAdmin() with @supabase/ssr reading those cookies
const store = new Map(setCookies.map((c) => {
  const pair = c.split(";")[0];
  const eq = pair.indexOf("=");
  return [pair.slice(0, eq), pair.slice(eq + 1)];
}));

const client = createServerClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  {
    cookies: {
      getAll: () => [...store.entries()].map(([name, value]) => ({ name, value })),
      setAll: (all) => {
        for (const { name, value } of all) store.set(name, value);
      },
    },
  },
);

const { data, error } = await client.auth.getUser();
console.log("getUser user:", data.user?.email ?? null, "| error:", error?.message ?? "none");
