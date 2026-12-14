// POST /api/requirements/quick — post a job by hand (Ram, 14 Dec 2026).
//
// "Post a job" used to offer only openings that already existed (imported or from a client lead), so a new desk
// had nothing to choose. This takes the few things a person knows when they want to post — the job, the place,
// the pay, who it is for — makes the client if it is new, creates the opening and, if asked, puts it on the
// job site straight away.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCapability } from "@/lib/auth";
import { parseRupees } from "@/lib/money";
import { getSettings } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const text = (v, n) => String(v || "").trim().replace(/\s+/g, " ").slice(0, n);
// A job ad must not ask the candidate for money, or pick people by religion or caste.
const BAD = /\b(registration fee|joining fee|deposit to join|pay (us|me) (to|for)|caste|community only|brahmins? only|hindus? only|muslims? only|christians? only)\b/i;

export async function POST(req) {
  const gate = await requireCapability("requirement.write");
  if (!gate.ok) return gate.response;
  try {
    const b = await req.json().catch(() => ({}));
    const designation = text(b.designation, 120);
    const location = text(b.location, 120);
    const notes = String(b.notes || "").trim().slice(0, 2000) || null;
    if (!designation) return NextResponse.json({ error: "Enter the job (designation)." }, { status: 400 });
    if (!location) return NextResponse.json({ error: "Enter the place." }, { status: 400 });
    if (BAD.test(`${designation} ${notes || ""}`)) {
      return NextResponse.json({ error: "A job ad cannot ask the candidate for money, or choose people by religion or caste. Please change the words." }, { status: 400 });
    }
    const lo = b.takeHomeMin ? parseRupees(b.takeHomeMin) : null;
    const hi = b.takeHomeMax ? parseRupees(b.takeHomeMax) : null;
    if ((b.takeHomeMin && lo == null) || (b.takeHomeMax && hi == null)) {
      return NextResponse.json({ error: 'Write the salary as a number, e.g. 15000 or "15k".' }, { status: 400 });
    }
    let openings = Math.round(Number(b.openings));
    if (!Number.isFinite(openings) || openings < 1) openings = 1;

    // Who the job is for. Empty = the agency's own opening, filed under its own company name.
    const company = text(b.company, 200) || (await getSettings().catch(() => null))?.companyName || "Own openings";
    let client = await prisma.client.findFirst({ where: { name: { equals: company, mode: "insensitive" } } });
    if (!client) client = await prisma.client.create({ data: { name: company } });

    const created = await prisma.requirement.create({
      data: { clientId: client.id, designation, location, openings: Math.min(openings, 5000), takeHomeMin: lo, takeHomeMax: hi,
        shift: text(b.shift, 60) || null, notes, publishOnline: b.publish !== false, createdById: gate.user.id },
    });
    await prisma.auditLog.create({ data: { userId: gate.user.id, action: "create", entity: "Requirement", entityId: created.id,
      summary: `${designation} × ${created.openings} for ${client.name} (${location}) — posted by hand${created.publishOnline ? ", on the job site" : ""}` } })
      .catch((e) => console.error("[requirements/quick] audit write failed:", e?.message));
    return NextResponse.json({ requirement: { id: created.id, designation, location, openings: created.openings, publishOnline: created.publishOnline } }, { status: 201 });
  } catch (e) {
    console.error("[POST /api/requirements/quick]", e?.message || e);
    return NextResponse.json({ error: "Could not post the job." }, { status: 500 });
  }
}
