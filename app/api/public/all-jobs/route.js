// GET /api/public/all-jobs — every agency's published openings in one list (13 Dec 2026).
// Read by ungalpro.com/jobs (the common list). Same public fields as /api/public/jobs: never the client's name.
import { NextResponse } from "next/server";
import { prisma, MAIN, ensureAgencies, agencySlugs, runAs } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { payLine, expLine, shiftLabel } from "@/app/careers/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const list = await ensureAgencies();
  const names = new Map(list.map((a) => [a.slug, a.name]));
  const jobs = [];
  let partial = false;
  for (const slug of agencySlugs()) {
    try {
      await runAs(slug, async () => {
        const settings = await getSettings();
        if (!settings.careersEnabled) return;
        const rows = await prisma.requirement.findMany({
          where: { status: "open", publishOnline: true },
          orderBy: [{ priority: "desc" }, { openedAt: "desc" }],
          take: 200,
          select: { id: true, designation: true, domain: true, location: true, openings: true, shift: true, expMinMonths: true, expMaxMonths: true, takeHomeMin: true, takeHomeMax: true, openedAt: true },
        });
        const agencyName = slug === MAIN ? settings.companyName : names.get(slug) || settings.companyName;
        for (const r of rows) jobs.push({ agency: slug, agencyName, id: r.id, title: r.designation, domain: r.domain || null, location: r.location || null,
          openings: r.openings || null, pay: payLine(r) || null, experience: expLine(r) || null, shift: r.shift ? shiftLabel(r.shift) : null, openedAt: r.openedAt,
          url: `/careers/a/${slug}/jobs/${r.id}` }); // the first agency is /careers/a/main/…, so a visitor's earlier agency cookie cannot send them to the wrong database
      });
    } catch (e) { partial = true; console.error("[all-jobs]", slug, e?.message); }
  }
  jobs.sort((a, b) => new Date(b.openedAt || 0) - new Date(a.openedAt || 0));
  return NextResponse.json({ jobs, partial }, { headers: { "Cache-Control": "public, max-age=300" } });
}
