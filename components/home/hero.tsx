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
    <section className="relative isolate flex min-h-[42rem] items-center justify-center overflow-hidden border-b border-rule px-4 py-10 sm:min-h-[40rem] sm:px-8">
      <Image
        src="/event-image.webp"
        alt=""
        fill
        preload
        sizes="100vw"
        className="absolute inset-0 -z-20 object-cover object-center"
      />
      <div className="absolute inset-0 -z-10 bg-black/35" aria-hidden="true" />

      <div className="w-full max-w-4xl rounded-2xl border border-white/70 bg-paper/95 px-5 py-10 text-center shadow-lift backdrop-blur-sm sm:px-10 sm:py-12">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-stamp">
          Events by Manya
        </p>

        <h1 className="mx-auto mt-4 max-w-3xl text-balance text-4xl font-extrabold leading-[1.08] tracking-tight text-ink sm:text-5xl lg:text-6xl">
          Reserve your ideal stall.
          <span className="mt-2 block text-stamp">Priced transparently.</span>
        </h1>

        <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-ink2 sm:text-lg">
          Select your exhibition table on the floor plan, pay via UPI QR code,
          and upload your payment proof. Your table is confirmed after instant
          verification with an official digital receipt.
        </p>

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="#events"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-stamp px-5 py-3 text-sm font-semibold text-white shadow-lift transition-[background-color,transform] duration-fast hover:-translate-y-0.5 hover:bg-[#4338ca] active:translate-y-0 active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stamp sm:w-auto"
            >
              Explore Events
              <ArrowDown className="size-4" />
            </Link>
            <Link
              href="/lookup"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-rule2 bg-surface px-5 py-3 text-sm font-semibold text-ink shadow-lift transition-[border-color,background-color,transform] duration-fast hover:-translate-y-0.5 hover:border-stamp hover:bg-stamptint active:translate-y-0 active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stamp sm:w-auto"
            >
              Check Existing Booking
            </Link>
        </div>

        <div className="mt-10">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink3">
            Follow the exhibition
          </p>
          <div className="mt-3 flex items-center justify-center gap-2.5">
            {SOCIALS.map((social) => (
              <a
                key={social.label}
                href={social.href}
                {...(social.external
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
                aria-label={social.label}
                title={social.label}
                className="grid size-11 place-items-center rounded-full border border-rule2 bg-surface text-ink2 transition-[border-color,background-color,color,transform] duration-fast hover:-translate-y-0.5 hover:border-stamp hover:bg-stamptint hover:text-stamp active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stamp"
              >
                <social.icon className="size-[18px]" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
