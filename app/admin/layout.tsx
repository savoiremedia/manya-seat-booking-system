import type { ReactNode } from "react";

/** Admin shell — no site footer (AdminChrome draws the sidebar/header). */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <main className="admin-theme flex flex-1 flex-col">{children}</main>
  );
}
