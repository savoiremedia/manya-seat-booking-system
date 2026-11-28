import { NextResponse, type NextRequest } from "next/server";
import { LEAD_COOKIE } from "@/lib/leads";

/**
 * Lead gate — public visitors land on /welcome until they hand over their
 * details. Runs before any page renders, so the site content is never sent
 * to a gated browser (not even inside the RSC payload).
 */
export function proxy(request: NextRequest) {
  if (request.cookies.get(LEAD_COOKIE)?.value) {
    return NextResponse.next();
  }

  const url = request.nextUrl.clone();
  url.pathname = "/welcome";
  url.search = "";
  if (request.nextUrl.pathname !== "/") {
    // remember where they were headed so the gate can send them back
    url.searchParams.set("from", request.nextUrl.pathname);
  }
  return NextResponse.redirect(url);
}

export const config = {
  // every site route except the gate page, the API, admin and static files
  matcher: ["/((?!api|admin|welcome|_next|.*\\.).*)"],
};
