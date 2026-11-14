import type { ReactNode } from "react";
import { Footer } from "@/components/footer";

/** Public site shell — content + poster footer. Admin has its own layout. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <main className="flex flex-1 flex-col">{children}</main>
      <Footer />
    </>
  );
}
