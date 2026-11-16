import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  CalendarDays,
  Inbox,
  LayoutGrid,
  LogOut,
  Menu,
  Receipt,
  Ticket,
  X,
  type LucideIcon,
} from "lucide-react";
import { browser } from "@/lib/supabase/client";

export function useAdmin() {
  const [ok, setOk] = useState<boolean | null>(null);
  const [email, setEmail] = useState<string>("");
  useEffect(() => {
    let stop = false;
    (async () => {
      try {
        const { data } = await browser().auth.getUser();
        if (stop) return;
        setOk(!!data.user);
        setEmail(data.user?.email ?? "");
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
    email,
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

/* ——— nav: grouped like the reference shell ——— */
const NAV: { label: string; items: readonly (readonly [string, string, LucideIcon])[] }[] = [
  {
    label: "Operate",
    items: [
      ["/admin", "Review queue", Inbox],
      ["/admin/book", "Book seat", Ticket],
    ],
  },
  {
    label: "Catalog",
    items: [
      ["/admin/events", "Events", CalendarDays],
      ["/admin/seats", "Seat chart", LayoutGrid],
    ],
  },
  {
    label: "Records",
    items: [["/admin/users", "All bookings", Receipt]],
  },
] as const;

export function AdminChrome({
  title,
  subtitle,
  status,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  /** header status pill — used by the live queue only */
  status?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { ok, email, signOut } = useAdmin();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // navigating from the drawer closes it
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  if (ok === null) {
    return (
      <div className="mx-auto w-full max-w-5xl px-5 py-20 sm:px-8">
        <div className="h-24 w-full animate-pulse rounded-lg bg-muted" role="status" aria-label="Checking access" />
      </div>
    );
  }

  if (!ok) {
    return <SignIn />;
  }

  const initials = (email || "A").slice(0, 1).toUpperCase();

  return (
    <div className="min-h-dvh bg-background">
      {/* ——— sidebar: fixed rail on desktop, slide-in drawer below lg ——— */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border bg-card transition-transform duration-fast ease-ledger lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* brand */}
        <div className="flex items-center gap-3 px-4 pt-5 pb-4">
          <span
            aria-hidden
            className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary pt-1 text-lg font-bold text-primary-foreground"
          >
            M
          </span>
          <div className="min-w-0">
            <p className="text-base font-bold tracking-tight leading-none">
              Event By Manya
            </p>
            <p className="label-mono mt-1.5 text-muted-foreground">
              Admin console
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
            className="ml-auto rounded-full p-1.5 text-muted-foreground transition-colors duration-fast hover:text-foreground lg:hidden"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        {/* groups */}
        <nav aria-label="Admin" className="flex-1 overflow-y-auto px-3 pb-4">
          {NAV.map((group) => (
            <div key={group.label} className="mt-5 first:mt-2">
              <p className="label-mono px-3 text-muted-foreground">
                {group.label}
              </p>
              <ul className="mt-1.5 flex flex-col gap-0.5">
                {group.items.map(([href, label, Icon]) => {
                  const active = pathname === href;
                  return (
                    <li key={href}>
                      <Link
                        href={href}
                        aria-current={active ? "page" : undefined}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors duration-fast focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card ${
                          active
                            ? "bg-muted font-medium text-foreground"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        }`}
                      >
                        <Icon size={17} strokeWidth={2} aria-hidden />
                        {label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* profile */}
        <div className="border-t border-border p-4">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="label-mono grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"
            >
              {initials}
            </span>
            <p className="min-w-0 truncate text-sm text-muted-foreground">
              {email}
            </p>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="label-mono mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border px-4 py-2 text-muted-foreground transition-colors duration-fast hover:border-foreground hover:bg-primary hover:text-primary-foreground"
          >
            <LogOut size={14} aria-hidden />
            Sign out
          </button>
        </div>
      </aside>

      {open && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 cursor-default bg-foreground/50 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* ——— content column ——— */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-sm">
          <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-3.5 sm:px-8">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
              className="-ml-1 rounded-lg border border-border p-2 text-muted-foreground transition-colors duration-fast hover:border-foreground hover:text-foreground lg:hidden"
            >
              <Menu size={18} aria-hidden />
            </button>

            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-bold tracking-tight leading-none sm:text-3xl">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-1.5 truncate text-sm text-muted-foreground">
                  {subtitle}
                </p>
              )}
            </div>

            {status && (
              <span className="label-mono hidden shrink-0 rounded-full border border-border bg-card px-3 py-1.5 text-muted-foreground sm:inline-flex">
                {status}
              </span>
            )}

            {actions}

           
          </div>
        </header>

        <div className="mx-auto w-full max-w-7xl px-4 pt-6 pb-20 sm:px-8 sm:pt-8">
          {children}
        </div>
      </div>
    </div>
  );
}

/** Quick-stat card — the one shape every admin summary uses. */
export function StatCard({
  label,
  value,
  tone = "",
  icon: Icon,
}: {
  label: string;
  value: string;
  tone?: string;
  icon?: LucideIcon;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center gap-2.5">
        {Icon && (
          <span
            aria-hidden
            className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground"
          >
            <Icon size={16} strokeWidth={2} />
          </span>
        )}
        <p className="label-mono text-muted-foreground">{label}</p>
      </div>
      <p className={`tabular mt-2.5 text-2xl font-semibold sm:text-3xl ${tone}`}>
        {value}
      </p>
    </div>
  );
}

function SignIn() {
  const [pw, setPw] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="mx-auto w-full max-w-md px-5 py-16 sm:px-8 sm:py-24">
      <div className="rounded-lg border border-border bg-card px-6 py-8 sm:px-8">
        <span className="label-mono rounded-full border border-border px-2.5 py-1 text-muted-foreground">
          Admin
        </span>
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
