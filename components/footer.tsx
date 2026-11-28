import Link from "next/link";
import { Mail, Phone, Ticket } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white text-slate-600">
      <div className="mx-auto w-full max-w-7xl px-5 py-12 sm:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 md:grid-cols-4">
          {/* Brand info */}
          <div className="md:col-span-2">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-lg">
              <div className="flex size-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <Ticket className="size-4" />
              </div>
              <span>Manya Masand</span>
            </div>
            <p className="mt-3 max-w-sm text-sm text-slate-500 leading-relaxed">
              "Join us for the most vibrant celebration of lifestyle, food, and culture. Book your spot today and be part of the experience."
            </p>
          </div>

          {/* Contact */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Contact Us
            </h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li className="flex items-center gap-2 text-slate-500">
                <Phone className="size-4 text-indigo-600" />
                <span className="text-slate-600">
                  <a href="tel:9130333700" className="hover:text-indigo-600 transition-colors">
                    9130333700
                  </a>{" "}
                  /{" "}
                  <a href="tel:9322333700" className="hover:text-indigo-600 transition-colors">
                    9322333700
                  </a>
                </span>
              </li>
              <li className="flex items-center gap-2 text-slate-500">
                <Mail className="size-4 text-indigo-600" />
                <span>
                  <a href="mailto:manyamasand@gmail.com" className="hover:text-indigo-600 transition-colors">
                    manyamasand@gmail.com
                  </a>
                </span>
              </li>
              <li className="flex items-center gap-2 text-slate-500">
                <svg
                  className="size-4 text-indigo-600"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M20.55 3.34C18.07-1.11 13.52.05 12 3.06c-2.62 2.11-3.7 6.11-2.13 9.12-.66 1.73-1.26 3.68-1.26 3.68s-.22 1.26.57 2.05c1.03 1.01 3.57 1.17 4.65 1.17l.07.01c1.59-.02 3.31-.78 4.46-2.22.91-1.14 1.24-2.35 1.24-2.35s-.63.43-1.69 1.23c-.79.59-1.63 1.07-1.63 1.07s-.66.63-1.52 2.23c-.3.57-.32 1.02-.15 1.17l.07.04c2.86 1.12 5.39-1.73 7.5-4.12 1.3-1.48 2.34-3.64 2.85-5.23 3.07-9.49-3.07-18.4-3.07-18.4z" />
                </svg>
                <span>
                  <a
                    href="https://wa.me/919322333700"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-indigo-600 transition-colors"
                  >
                    WhatsApp: 919322333700
                  </a>
                </span>
              </li>
            </ul>
          </div>

          {/* Social */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Follow Us
            </h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <a
                  href="https://www.instagram.com/events_by_manya"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 hover:text-indigo-600 transition-colors"
                >
                  <svg
                    className="size-4 text-indigo-600"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <rect width="20" height="20" x="2" y="2" rx="5" />
                    <circle cx="12" cy="12" r="3" />
                    <path d="M16.5 7.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0z" />
                  </svg>
                  <span>Instagram</span>
                </a>
              </li>
              <li>
                <a
                  href="https://www.facebook.com/people/ManyaS/100076825328095/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 hover:text-indigo-600 transition-colors"
                >
                  <svg
                    className="size-4 text-indigo-600"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M22 12c0-5.52-4.48-10-10-10H9.5C6.48 2 2 6.48 2 12c0 4.99 3.66 9.09 8.45 9.82v-6.08h-2.54v-2.81h2.54V9.25c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.24.14 2.24.14v2.45h-1.26c-1.35 0-1.63.82-1.63 1.53v1.54h2.39l-.27 2.81h-2.12v6.08C14.84 21.09 18.5 17 18.5 12c0-5.52-4.48-10-10-10" />
                  </svg>
                  <span>Facebook</span>
                </a>
              </li>
            </ul>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Quick Links
            </h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href="/" className="hover:text-indigo-600 transition-colors">
                  Upcoming Events
                </Link>
              </li>
              <li>
                <Link href="/lookup" className="hover:text-indigo-600 transition-colors">
                  Check Booking Status
                </Link>
              </li>
              <li>
                <Link
                  href="/stall-info"
                  className="hover:text-indigo-600 transition-colors"
                >
                  Stall Instructions &amp; Terms
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-slate-100 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} Manya Masand. All rights reserved.</p>
          <div className="flex gap-4">
            <Link href="/lookup" className="hover:text-slate-700">
              Find My Ticket
            </Link>
            <span>•</span>
            <Link href="/admin" className="hover:text-slate-700">
              Organizer Login
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
