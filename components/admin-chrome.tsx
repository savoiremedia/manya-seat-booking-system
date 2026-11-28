import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Menu, type LucideIcon } from "lucide-react";
import { browser } from "@/lib/supabase/client";
import { AdminSidebar } from "./admin-sidebar";
import { SignIn } from "./admin-signin";
import { AdminQrButton } from "./admin-qr-dialog";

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

  return (
    <div className="min-h-dvh bg-background">
      {/* ——— sidebar: fixed rail on desktop, slide-in drawer below lg ——— */}
      <AdminSidebar
        open={open}
        onClose={() => setOpen(false)}
        email={email}
        onSignOut={signOut}
      />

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

            <AdminQrButton />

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
