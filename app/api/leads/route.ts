import { NextResponse } from "next/server";
import { db } from "@/lib/supabase/server";
import { LEAD_COOKIE, LEAD_COOKIE_MAX_AGE } from "@/lib/leads";

/** Turn "@handle" / "instagram.com/x" into a clean profile URL. */
function normaliseInstagram(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  if (/^https?:\/\//i.test(v)) return v.replace(/\/+$/, "");
  const handle = v.replace(/^@+/, "").replace(/^instagram\.com\//i, "");
  if (!handle) return null;
  return `https://instagram.com/${handle}`;
}

/**
 * Save a home-page lead (name / phone / Instagram) and unlock the site for
 * this browser. The cookie is what the public layout checks before rendering
 * anything else.
 */
export async function POST(req: Request) {
  let body: { name?: string; phone?: string; instagram?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }

  const name = (body.name ?? "").trim().replace(/\s+/g, " ");
  const phone = (body.phone ?? "").trim();
  const digits = phone.replace(/\D/g, "");
  const instagram = normaliseInstagram(body.instagram ?? "");

  if (name.length < 2) {
    return NextResponse.json({ error: "invalid_details", field: "name" }, { status: 400 });
  }
  if (digits.length < 10) {
    return NextResponse.json({ error: "invalid_details", field: "phone" }, { status: 400 });
  }

  const referer = req.headers.get("referer") ?? "";
  let page = "/";
  try {
    page = referer ? new URL(referer).pathname : "/";
  } catch {
    page = "/";
  }

  const { error } = await db().from("visitor_leads").insert({
    name,
    phone: digits,
    instagram,
    page,
  });

  if (error) {
    return NextResponse.json({ error: "lead_save_failed" }, { status: 500 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(LEAD_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: LEAD_COOKIE_MAX_AGE,
  });
  return res;
}
