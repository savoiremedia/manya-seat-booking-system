"use client";

import { useState } from "react";

/** Full-screen staff sign-in for the admin console — what unauthenticated
 *  visitors see instead of the chrome. */
export function SignIn() {
  const [pw, setPw] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="mx-auto w-full max-w-md px-5 py-16 sm:px-8 sm:py-24">
      <div className="rounded-lg border border-border bg-card px-6 py-8 sm:px-8">
        <h1 className="mt-4 text-3xl font-bold tracking-tight leading-[1.05]">
          Sign in to Event By Manya
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Staff access only. Sign in with the venue account email and password.
        </p>

        <form
          className="mt-7"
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
          <label htmlFor="email" className="label-mono block text-muted-foreground">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!error}
            className={`mt-1.5 w-full rounded-lg border bg-background px-3.5 py-2.5 outline-none transition-colors duration-fast focus:border-ring focus:ring-1 focus:ring-ring ${
              error ? "border-destructive" : "border-border"
            }`}
          />
          <label htmlFor="pw" className="label-mono mt-4 block text-muted-foreground">
            Password
          </label>
          <input
            id="pw"
            type="password"
            autoComplete="current-password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            aria-invalid={!!error}
            className={`mt-1.5 w-full rounded-lg border bg-background px-3.5 py-2.5 outline-none transition-colors duration-fast focus:border-ring focus:ring-1 focus:ring-ring ${
              error ? "border-destructive" : "border-border"
            }`}
          />
          <div className="mt-2 min-h-4">
            {error && (
              <p id="pw-err" role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={busy}
            aria-busy={busy}
            className="label-mono mt-4 w-full rounded-lg bg-primary px-4 py-3.5 text-primary-foreground transition-all duration-fast ease-ledger hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card active:translate-y-px disabled:opacity-60"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
