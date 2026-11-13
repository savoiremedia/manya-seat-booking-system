import Link from "next/link";

export function Navbar() {
  return (
    <header className="absolute w-full top-0 z-40 ">
      <div className="mx-auto flex w-full max-w-6xl  justify-between gap-4 px-5 py-4 sm:px-8">
        <Link href="/" className="group flex items-baseline gap-3">
          <span className="font-heading text-xl leading-none tracking-wide uppercase">
            Event By Manya
          </span>
        </Link>
        <nav
          aria-label="Main"
          className="label-mono md:text-base flex items-center gap-5 text-ink2"
        >
          <Link
            href="/lookup"
            className="transition-colors duration-fast hover:text-ink"
          >
            My booking
          </Link>
        </nav>
      </div>
    </header>
  );
}
