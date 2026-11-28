"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Menu, Ticket, X } from "lucide-react";

interface NavEvent {
  slug: string;
  name: string;
}

export function NavbarClient({ events }: { events: NavEvent[] }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const first = events[0];
  const second = events[1];

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto grid h-16 w-full max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 sm:px-8">
        {/* left — first event on desktop, hamburger on mobile */}
        <div className="flex min-w-0 items-center gap-2 justify-self-start">
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            className="-ml-1 cursor-pointer rounded-lg p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 md:hidden"
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>

          {first && (
            <Link
              href={`/events/${first.slug}`}
              className="hidden max-w-[11rem] truncate text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 md:inline-flex"
            >
              {first.name}
            </Link>
          )}
        </div>

        {/* center — logo */}
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex min-w-0 items-center gap-2.5 justify-self-center transition-opacity hover:opacity-90"
        >
          <Image
            src="/logo.jpeg"
            alt="Event by Manya"
            width={36}
            height={36}
            className="size-9 shrink-0 rounded-full border border-slate-200 object-cover"
          />
          <span className="hidden truncate text-base font-bold tracking-tight text-slate-900 sm:block sm:text-lg">
            Event By Manya
          </span>
        </Link>

        {/* right — second event + my booking */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-5 justify-self-end md:flex"
        >
          {second && (
            <Link
              href={`/events/${second.slug}`}
              className="max-w-[12rem] truncate text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
            >
              {second.name}
            </Link>
          )}

          <Link
            href="/lookup"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:border-slate-900 hover:bg-slate-900 hover:text-white"
          >
            My Booking
          </Link>
        </nav>
      </div>

      {/* mobile drawer */}
      {mobileOpen && (
        <div className="border-b border-slate-200 bg-white px-5 py-4 shadow-lg md:hidden">
          <nav aria-label="Mobile" className="flex flex-col gap-1">
            {events.map((ev) => (
              <Link
                key={ev.slug}
                href={`/events/${ev.slug}`}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-indigo-700"
              >
                <Ticket className="size-4 shrink-0 text-indigo-500" />
                <span className="truncate">{ev.name}</span>
              </Link>
            ))}

            <Link
              href="/lookup"
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
            >
              My Booking
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
