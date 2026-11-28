import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LeadGate } from "@/components/lead-gate";
import { LEAD_COOKIE } from "@/lib/leads";

/** The one page every new visitor hits first. */
export default async function WelcomePage() {
  const store = await cookies();
  if (store.get(LEAD_COOKIE)?.value) {
    redirect("/");
  }
  return <LeadGate />;
}
