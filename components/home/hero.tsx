import Link from "next/link";
import { Navbar } from "../navbar";

/* The reference opens on a full-bleed sunset photograph. We have no photo
   (image generation is out of credits), so the backdrop is built from two
   gradients: a warm sun glow over an amber→brown→ink ramp. */

const BACKDROP =
  "radial-gradient(70% 42% at 50% 20%, rgba(255,241,183,0.95), rgba(255,241,183,0) 70%), linear-gradient(180deg, #f6d373 0%, #f0ab4f 32%, #e0803c 55%, #a4542b 74%, #57443a 89%, #3c3735 100%)";

const DATES = [
  { ev: "Jazz Under the Dome", date: "12 Dec 2026" },
  { ev: "Founders Summit 2027", date: "09 Jan 2027" },
];

const STATES = [
  {
    swatch: "border-rule2 bg-surface",
    name: "White",
    state: "Unbooked",
    note: "Free to hold for 15 minutes.",
  },
  {
    swatch: "border-wait bg-wait",
    name: "Grey",
    state: "Waiting",
    note: "Held or under verification.",
  },
  {
    swatch: "border-book bg-book",
    name: "Green",
    state: "Booked",
    note: "Confirmed. Receipt issued.",
  },
];

export function Hero() {
  return (
    <section style={{ backgroundImage: BACKDROP }}>
      <header className="mb-20">
        <Navbar />
      </header>
      <div className="relative flex md:min-h-screen flex-col justify-between overflow-hidden px-5 pt-12 pb-14 sm:px-8">
        <div className="mx-auto w-full max-w-6xl lg:space-y-10 flex flex-col justify-center items-center">
          <h1 className="mt-6 md:text-center text-[clamp(2.75rem,8.5vw,10rem)] leading-[0.92] tracking-[-0.02em] text-ink uppercase">
            Every seat priced
            <br />
            on its own.
          </h1>

          <div className="mt-10 flex max-w-3xl flex-wrap gap-x-16 gap-y-6">
            {DATES.map((d) => (
              <div key={d.ev}>
                <p className="label-mono font-medium text-ink2">{d.ev}</p>
                <p className="font-heading mt-1 text-2xl tracking-tight text-ink uppercase sm:text-3xl">
                  {d.date}
                </p>
              </div>
            ))}
          </div>
          <p className="max-w-xl lg:max-w-4xl lg:text-center mt-14 text-lg leading-relaxed text-paper sm:text-xl">
            Choose a seat, pay the exact amount by QR, upload the screenshot.
            Our team verifies it, your seat turns green, and a receipt reaches
            your mail.
          </p>

          <Link
            href="#events"
            className=" text-lg rounded- tracking-wide rounded-full mt-10  hover:bg-ink px-10 py-4 text-paper transition-all duration-fast bg-stamp active:translate-y-px"
          >
            See the events 
          </Link>
        </div>
      </div>

 
    </section>
  );
}
