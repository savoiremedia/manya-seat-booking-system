import { getNavEvents } from "@/lib/catalog";
import { NavbarClient } from "./navbar-client";

export async function Navbar() {
  const events = await getNavEvents();
  return <NavbarClient events={events} />;
}
