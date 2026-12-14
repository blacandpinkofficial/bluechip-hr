// POST /api/auth/logout
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { COOKIE, destroySession } from "@/lib/auth";
import { AGENCY_COOKIE } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function signOut() {
  const token = cookies().get(COOKIE)?.value;
  // Never let a stale or already-deleted session stop the sign-out.
  await Promise.resolve(destroySession(token)).catch((e) =>
    console.error("[logout] destroySession failed:", e?.message)
  );

  // The Sign out control is a plain <form method="post">, so the browser
  // NAVIGATES here. A RELATIVE Location is essential: behind the Cloudflare
  // tunnel req.url is http://localhost:3100/..., so an absolute redirect built
  // from it sent the user to localhost and showed an error page.
  const res = new NextResponse(null, { status: 303, headers: { Location: "/login" } });
  res.cookies.set(COOKIE, "", { path: "/", expires: new Date(0) });
  res.cookies.set(AGENCY_COOKIE, "", { path: "/", expires: new Date(0) });
  return res;
}

export async function POST() {
  return signOut();
}

// A bookmarked or typed /api/auth/logout also lands on the sign-in page.
export async function GET() {
  return signOut();
}
