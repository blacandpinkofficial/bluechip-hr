// middleware.js — the outer gate.
//
// This runs on the edge runtime, which cannot reach Prisma, so it only checks
// that a session cookie is PRESENT. Whether that cookie is valid is decided in
// lib/auth.js on the server, on every request that matters.
//
// So this is a redirect for convenience, never a security boundary. Every API
// handler still calls requireCapability() for itself. Two layers, and only the
// inner one is load-bearing.

import { NextResponse } from "next/server";

// Everything a signed-out visitor may reach. The careers page and its two
// endpoints are here deliberately; they enforce their own rules (the page can
// be switched off, and the apply route is rate limited) rather than relying on
// a session that a candidate will never have.
// /api/cron is here because the nightly job authenticates with a shared secret
// header, not a session cookie. Without this entry the edge middleware 401s the
// timer before the handler runs, and the timer's log says "401" — which reads
// as a wrong secret, not a routing rule. The handler checks the secret itself,
// in constant time; this line only gets the request as far as the handler.
// /careers is the public shopfront served at jobs.ungalpro.com (and later
// careers.bluechiphr.com). It is the same app behind the same tunnel, so the
// only thing separating "the careers site" from "the office system" is this
// list and the capability check inside every other handler. It is listed as a
// prefix so /careers, /careers/jobs and /careers/jobs/<id> all pass; nothing
// under /careers reads a session.
const PUBLIC = [
  "/login",
  "/api/auth/login",
  "/api/auth/logout", // idempotent even if the HR cookie already expired
  "/api/health",
  "/jobs",
  "/careers",
  "/api/public",
  "/api/cron",
  // Crawler metadata. Both of these were redirecting to /login, which did the
  // opposite of what they exist for: app/robots.js is a deny-everything-except
  // /careers policy, so a crawler that cannot read it falls back to its own
  // default and indexes /login, /dashboard and the API paths — exactly what
  // the file was written to prevent. And nothing ever fetched the sitemap,
  // because the only pointer to it lives inside that unreachable robots.txt.
  // Next generates both from app/robots.js and app/sitemap.js; neither reads
  // a session.
  "/robots.txt",
  "/sitemap.xml",
];

// jobs.ungalpro.com is the public job board only (UngalPro HR, 6 Dec 2026): the office system (login, dashboard,
// candidates…) is never served on that hostname — everything else is sent to /careers. Staff use hr.ungalpro.com.
const JOBS_HOSTS = ["jobs.ungalpro.com", "careers.blacandpink.com"];
const JOBS_OK = ["/careers", "/api/public", "/_next", "/robots.txt", "/sitemap.xml", "/favicon.ico", "/api/health"];

export function middleware(req) {
  const { pathname } = req.nextUrl;
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "").split(":")[0].toLowerCase();
  if (JOBS_HOSTS.includes(host) && !JOBS_OK.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const url = req.nextUrl.clone(); url.pathname = "/careers"; url.search = ""; return NextResponse.redirect(url);
  }

  // An agency's own careers page: /careers/a/<slug>/… shows the normal careers pages from THAT agency's database
  // (13 Dec 2026). The header picks the database for this request (lib/prisma.js); the bc_pub cookie keeps the
  // same agency for the links and the apply form that follow. The first agency's own page is /careers/a/main.
  const ag = /^\/careers\/a\/([a-z][a-z0-9]{1,29})(\/.*)?$/.exec(pathname);
  if (ag) {
    const url = req.nextUrl.clone(); url.pathname = "/careers" + (ag[2] || "");
    const h = new Headers(req.headers); h.set("x-hr-agency", ag[1]);
    const res = NextResponse.rewrite(url, { request: { headers: h } });
    res.cookies.set("bc_pub", ag[1], { path: "/", sameSite: "lax", httpOnly: true, maxAge: 6 * 3600 });
    return res;
  }
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return NextResponse.next();
  }

  const hasCookie = req.cookies.has("bc_session");
  if (!hasCookie) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    }
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico|webp)$).*)"],
};
