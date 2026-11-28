import { Mail, Phone } from "lucide-react";
import { InstagramIcon, WhatsAppIcon } from "@/components/brand-icons";

/**
 * Organiser contact details — "Event By Manya". Compact footer-style block
 * used at the bottom of the booking popup / info pages.
 */
export function OrganizerContact() {
  return (
    <section className="mt-6 rounded-2xl bg-white px-4 py-4 text-slate-600 sm:px-6">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
        Contact Event By Manya
      </p>
      <p className="mt-1.5 text-xs text-slate-500">
        Questions about your booking or the tables? Reach out — the team is on
        site through the exhibition.
      </p>

      <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Phone
          </dt>
          <dd className="mt-0.5 flex items-center gap-2 text-xs">
            <Phone className="size-3.5 shrink-0 text-indigo-600" aria-hidden />
            <a
              href="tel:9322333700"
              className="text-slate-700 underline underline-offset-4 hover:text-indigo-600"
            >
              +919322333700
            </a>
          </dd>
        </div>

        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Email
          </dt>
          <dd className="mt-0.5 flex items-center gap-2 text-xs">
            <Mail className="size-3.5 shrink-0 text-indigo-600" aria-hidden />
            <a
              href="mailto:manyamasand@gmail.com"
              className="text-slate-700 underline underline-offset-4 hover:text-indigo-600"
            >
              manyamasand@gmail.com
            </a>
          </dd>
        </div>

        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            WhatsApp
          </dt>
          <dd className="mt-0.5 flex items-center gap-2 text-xs">
            <WhatsAppIcon className="size-3.5 shrink-0 text-indigo-600" />
            <a
              href="https://wa.me/919322333700"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-700 underline underline-offset-4 hover:text-indigo-600"
            >
              919322333700
            </a>
          </dd>
        </div>

        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Instagram
          </dt>
          <dd className="mt-0.5 flex items-center gap-2 text-xs">
            <InstagramIcon className="size-3.5 shrink-0 text-indigo-600" />
            <a
              href="https://www.instagram.com/events_by_manya"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-700 underline underline-offset-4 hover:text-indigo-600"
            >
              @events_by_manya
            </a>
          </dd>
        </div>
      </dl>
    </section>
  );
}
