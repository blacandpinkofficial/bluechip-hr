// POST /api/agencies — the first agency's owner switches another agency on or off (13 Dec 2026).
import { NextResponse } from "next/server";
import { prisma, MAIN, currentAgency, ensureAgencies } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req) {
  const s = await getSession();
  if (!s || s.user.role !== "owner" || currentAgency() !== MAIN) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const f = await req.formData();
  const slug = String(f.get("slug") || "");
  if (/^[a-z][a-z0-9]{1,29}$/.test(slug)) {
    await prisma.agency.update({ where: { slug }, data: { active: f.get("action") === "on" } }).catch(() => {});
    await ensureAgencies(true);
  }
  return NextResponse.redirect(new URL("/agencies", req.url), 303);
}
