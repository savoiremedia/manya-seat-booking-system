import Link from "next/link";
import Image from "next/image";
import { ArrowDown, Mail } from "lucide-react";
import {
  FacebookIcon,
  InstagramIcon,
  WhatsAppIcon,
} from "@/components/brand-icons";

const SOCIALS = [
  {
    label: "Instagram",
    href: "https://www.instagram.com/events_by_manya",
    icon: InstagramIcon,
    external: true,
  },
  {
    label: "WhatsApp",
    href: "https://wa.me/919322333700",
    icon: WhatsAppIcon,
    external: true,
  },
  {
    label: "Facebook",
    href: "https://www.facebook.com/people/ManyaS/100076825328095/",
    icon: FacebookIcon,
    external: true,
  },
  {
    label: "Email us",
    href: "mailto:manyamasand@gmail.com",
    icon: Mail,
    external: false,
  },
];

export async function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-white via-slate-50 to-slate-100 py-12 sm:py-20">
      {/* Background Image */}
      <div className="absolute inset-0 -z-10">
        <Image
          src="/events/event-image.webp"
          alt="Manya Masand event venue"
          fill
          sizes="100vw"
          className="object-cover opacity-30 sm:opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-white/50 via-slate-50/5 to-white/50" />
      </div>
      <div className="mx-auto w-full max-w-5xl px-4 sm:px-8 text-center relative z-10">
     
        {/* Main Heading */}
        <h1 className="mt-4 sm:mt-6 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-5xl md:text-6xl">
          Reserve Your Ideal Stall, <br className="hidden sm:inline" />
          <span className="text-indigo-600">Priced Transparently.</span>
        </h1>

        {/* Description */}
        <p className="mx-auto mt-4 sm:mt-6 max-w-2xl text-sm sm:text-lg text-slate-600 leading-relaxed">
          Select your exhibition tables on the floor plan, pay directly via UPI QR code, and upload your payment proof. 
          Your table is confirmed upon instant verification with an official digital receipt.
        </p>

        {/* Action Buttons */}
        <div className="mt-6 sm:mt-8 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
          <Link
            href="#events"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            Explore Events
            <ArrowDown className="size-4" />
          </Link>
          <Link
            href="/lookup"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:border-slate-400 hover:bg-slate-50"
          >
            Check Existing Booking
          </Link>
        </div>

        {/* Social links */}
        <div className="mt-8 sm:mt-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
            Follow the exhibition
          </p>
          <div className="mt-3 flex items-center justify-center gap-2.5">
            {SOCIALS.map((s) => (
              <a
                key={s.label}
                href={s.href}
                {...(s.external
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
                aria-label={s.label}
                title={s.label}
                className="grid size-11 place-items-center rounded-full border border-slate-300 bg-white/90 text-slate-600 shadow-xs transition hover:-translate-y-0.5 hover:border-indigo-300 hover:text-indigo-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              >
                <s.icon className="size-[18px]" />
              </a>
            ))}
          </div>
        </div>

    
      </div>
    </section>
  );
}
