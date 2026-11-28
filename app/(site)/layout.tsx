import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { LeadGate } from "@/components/lead-gate";
import { LEAD_COOKIE } from "@/lib/leads";

/** Public site shell — global navbar + content + clean footer.
 *  Visitors who haven't handed over their details see the lead gate first. */
export default async function SiteLayout({ children }: { children: ReactNode }) {
  const store = await cookies();
  const unlocked = !!store.get(LEAD_COOKIE)?.value;

  if (!unlocked) {
    return <LeadGate />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Navbar />
      <main className="flex flex-1 flex-col">{children}</main>
      <Footer />
    </div>
  );
}
