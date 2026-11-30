"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  Inbox,
  LayoutGrid,
  LogOut,
  QrCode,
  Receipt,
  Ticket,
  X,
  type LucideIcon,
} from "lucide-react";

/* ——— nav: grouped like the reference shell ——— */
const NAV: { label: string; items: readonly (readonly [string, string, LucideIcon])[] }[] = [
  {
    label: "Operate",
    items: [
      ["/admin", "Review queue", Inbox],
      ["/admin/book", "Book table", Ticket],
    ],
  },
  {
    label: "Catalog",
    items: [
      ["/admin/events", "Events", CalendarDays],
      ["/admin/seats", "Stall chart", LayoutGrid],
      ["/admin/qr", "Change QR", QrCode],
    ],
  },
  {
    label: "Records",
    items: [["/admin/users", "All bookings", Receipt]],
  },
] as const;

/** Admin sidebar — fixed rail on desktop, slide-in drawer below lg. */
export function AdminSidebar({
  open,
  onClose,
  email,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  email: string;
  onSignOut: () => void | Promise<void>;
}) {
  const pathname = usePathname();
  const initials = (email || "A").slice(0, 1).toUpperCase();

  return (
    <>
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
            onClick={onClose}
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
            onClick={onSignOut}
            className="label-mono mt-3 cursor-pointer inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border px-4 py-2 text-muted-foreground transition-colors duration-fast hover:border-foreground hover:bg-primary hover:text-primary-foreground"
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
          onClick={onClose}
          className="fixed inset-0 z-40 cursor-default bg-foreground/50 backdrop-blur-sm lg:hidden"
        />
      )}
    </>
  );
}
