import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { browser } from "@/lib/supabase/client";

export function useAdmin() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    let stop = false;
    (async () => {
      try {
        const { data } = await browser().auth.getUser();
        if (!stop) setOk(!!data.user);
      } catch {
        if (!stop) setOk(false);
      }
    })();
    return () => {
      stop = true;
    };
  }, []);
  return {
    ok,
    signOut: async () => {
      try {
        await fetch("/api/admin/logout", { method: "POST" });
      } catch {
        /* cookie clear happens server-side; reload re-checks anyway */
      }
      window.location.reload();
    },
  };
}

const TABS = [
  ["/admin", "Review queue"],
  ["/admin/seats", "Seat chart"],
  ["/admin/events", "Events"],
  ["/admin/book", "Book seat"],
  ["/admin/users", "All bookings"],
] as const;

export function AdminChrome({ children }: { children: ReactNode }) {
  const { ok, signOut } = useAdmin();
  const pathname = usePathname();

  if (ok === null) {
    return (
      <div className="mx-auto w-full max-w-5xl px-5 py-20 sm:px-8">
        <div className="h-24 w-full animate-pulse bg-tint" role="status" aria-label="Checking access" />
      </div>
    );
  }

  if (!ok) {
    return <SignIn />;
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-5 pt-8 pb-20 sm:px-8">
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-ink pb-3">
        <div className="flex flex-wrap items-baseline gap-6">
          <span className="font-heading text-xl">Event By Manya</span>
          <nav aria-label="Admin" className="label-mono flex flex-wrap gap-5">
            {TABS.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                aria-current={pathname === href ? "page" : undefined}
                className={`pb-1 transition-colors duration-fast ${
                  pathname === href
                    ? "border-b-2 border-stamp text-ink"
                    : "border-b-2 border-transparent text-ink3 hover:text-ink"
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="label-mono border border-rule2 px-3 py-1.5 transition-colors duration-fast hover:border-ink hover:bg-ink hover:text-paper"
        >
          Sign out
        </button>
      </div>
      {children}
    </div>
  );
}

function SignIn() {
  const [pw, setPw] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="mx-auto w-full max-w-md px-5 py-20 sm:px-8">
      <p className="label-mono text-stamp">Admin</p>
      <h1 className="mt-3 text-3xl font-medium">Sign in to the Event By Manya</h1>
      <p className="mt-3 text-sm text-ink2">
        Staff access only. Sign in with the venue account email and password.
      </p>

      <form
        className="mt-8"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!email || !pw || busy) return;
          setBusy(true);
          setError(null);
          try {
            const res = await fetch("/api/admin/login", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email, password: pw }),
            });
            if (!res.ok) {
              setError("That email or password doesn't match. Try again.");
              return;
            }
            window.location.reload();
          } catch {
            setError("Couldn't reach the server — try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label htmlFor="email" className="label-mono block text-ink2">
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={!!error}
          className={`mt-1.5 w-full border bg-paper px-3 py-3.5 outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp ${
            error ? "border-alarm" : "border-rule2"
          }`}
        />
        <label htmlFor="pw" className="label-mono block text-ink2 mt-3">
          Password
        </label>
        <input
          id="pw"
          type="password"
          autoComplete="current-password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          aria-invalid={!!error}
          className={`mt-1.5 w-full border bg-paper px-3 py-3.5 outline-none transition-colors duration-fast focus:border-stamp focus:ring-1 focus:ring-stamp ${
            error ? "border-alarm" : "border-rule2"
          }`}
        />
        <div className="mt-2 min-h-4">
          {error && (
            <p id="pw-err" role="alert" className="text-xs text-alarm">
              {error}
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="label-mono mt-5 w-full bg-ink px-4 py-3.5 text-paper transition-all duration-fast hover:bg-stamp focus-visible:ring-2 focus-visible:ring-stamp focus-visible:ring-offset-2 focus-visible:ring-offset-paper active:translate-y-px disabled:opacity-60"
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}