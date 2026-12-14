// scripts/demo-recruiter-activity.mjs — fake activity for the Recruiter calls report.
//
//   node scripts/demo-recruiter-activity.mjs
//
// In every agency database: uses the first active RECRUITER account (or makes a
// "DEMO Recruiter" if there is none) and logs, for today:
//   5 calls · 2 interviews booked · 1 placement (joined today)
// Everything hangs off DEMO-named candidates (phones 0090009001-005, which can
// never be real) and a "DEMO Recruiter Report Co" client, so
// `node scripts/unseed-demo.mjs --yes` removes it. Safe to re-run: it clears
// and rewrites its own rows each time.

import { PrismaClient } from "@prisma/client";
import fs from "node:fs";

if (!process.env.DATABASE_URL && fs.existsSync(".env")) {
  for (const line of fs.readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const MAIN_URL = process.env.DATABASE_URL;
if (!MAIN_URL) { console.error("DATABASE_URL is not set"); process.exit(1); }

function urlFor(slug) {
  if (slug === "main") return MAIN_URL;
  const u = new URL(MAIN_URL);
  u.pathname = `${u.pathname}_${slug}`;
  return u.toString();
}

const IST = 330 * 60000;
const now = new Date();
const istMidnight = (() => {
  const ist = new Date(now.getTime() + IST);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST);
})();
const istAt = (dayOffset, h, m = 0) => new Date(istMidnight.getTime() + dayOffset * 86400000 + (h * 60 + m) * 60000);

const PEOPLE = [
  { n: 1, name: "DEMO Priya S",   outcome: "connected",      notes: "Interested, 1 yr voice exp. Lined up for interview." },
  { n: 2, name: "DEMO Arun K",    outcome: "no-answer",      notes: null },
  { n: 3, name: "DEMO Divya R",   outcome: "connected",      notes: "Good English, ready to join in 15 days. Interview booked." },
  { n: 4, name: "DEMO Karthik M", outcome: "callback",       notes: "In a meeting — asked to call back tomorrow morning." },
  { n: 5, name: "DEMO Meena V",   outcome: "connected",      notes: "Confirmed joining today. Offer accepted." },
];
const phone = (n) => "0090009" + String(n).padStart(3, "0");

async function seed(slug) {
  const db = new PrismaClient({ datasources: { db: { url: urlFor(slug) } } });
  try {
    let rec = await db.user.findFirst({ where: { role: "recruiter", active: true }, orderBy: { createdAt: "asc" } });
    if (!rec) {
      rec = await db.user.upsert({
        where: { email: `demo.recruiter.${slug}@ungalpro.invalid` },
        update: { active: true },
        create: { name: "DEMO Recruiter", email: `demo.recruiter.${slug}@ungalpro.invalid`, role: "recruiter", passwordHash: "!demo-account-no-login" },
      });
    }

    const client = await db.client.upsert({
      where: { name: "DEMO Recruiter Report Co" },
      update: {},
      create: { name: "DEMO Recruiter Report Co", city: "Chennai", feeType: "percent", feeBps: 833 },
    });
    let reqmt = await db.requirement.findFirst({ where: { clientId: client.id, designation: "Customer Support (Voice)" } });
    if (!reqmt) {
      reqmt = await db.requirement.create({
        data: { clientId: client.id, designation: "Customer Support (Voice)", location: "Chennai", processType: "voice", openings: 5, feeType: "percent", feeBps: 833 },
      });
    }

    await db.$transaction(async (tx) => {
      const cands = [];
      for (const p of PEOPLE) {
        const c = await tx.candidate.upsert({
          where: { phone: phone(p.n) },
          update: { name: p.name, ownerId: rec.id, requirementId: reqmt.id, archived: false },
          create: { name: p.name, phone: phone(p.n), source: "demo-seed", location: "Chennai", ownerId: rec.id, requirementId: reqmt.id, stage: "contacted" },
        });
        cands.push(c);
      }
      const ids = cands.map((c) => c.id);
      await tx.placement.deleteMany({ where: { candidateId: { in: ids } } });
      await tx.interview.deleteMany({ where: { candidateId: { in: ids } } });
      await tx.candidateCall.deleteMany({ where: { candidateId: { in: ids } } });

      // 5 calls, spread over the morning so far (never in the future).
      const mins = [200, 150, 100, 60, 15];
      for (let i = 0; i < PEOPLE.length; i++) {
        const at = new Date(Math.max(istMidnight.getTime() + (i + 1) * 120000, now.getTime() - mins[i] * 60000));
        await tx.candidateCall.create({
          data: {
            candidateId: cands[i].id, userId: rec.id, calledAt: at, outcome: PEOPLE[i].outcome, notes: PEOPLE[i].notes,
            followUpAt: PEOPLE[i].outcome === "callback" ? istAt(1, 10, 30) : null,
          },
        });
        await tx.candidate.update({
          where: { id: cands[i].id },
          data: { callCount: 1, lastContactedAt: at, stage: i === 4 ? "joined" : i === 0 || i === 2 ? "lined-up" : "contacted",
                  nextFollowUpAt: PEOPLE[i].outcome === "callback" ? istAt(1, 10, 30) : null },
        });
      }

      // 2 interviews booked today by the recruiter.
      await tx.interview.create({ data: { candidateId: cands[0].id, requirementId: reqmt.id, scheduledAt: istAt(1, 11), mode: "direct", location: "Chennai", round: 1, outcome: "pending", createdById: rec.id } });
      await tx.interview.create({ data: { candidateId: cands[2].id, requirementId: reqmt.id, scheduledAt: istAt(2, 15), mode: "telephonic", round: 1, outcome: "pending", createdById: rec.id } });

      // 1 placement — Meena joined today.
      await tx.placement.create({
        data: {
          candidateId: cands[4].id, requirementId: reqmt.id, clientId: client.id, recruiterId: rec.id,
          selectedOn: now, joinedOn: now, ctcOfferedAnnual: 300000, takeHomeMonthly: 22000,
          designation: "Customer Support (Voice)", location: "Chennai", feeType: "percent", feeBps: 833,
          revenue: Math.round((300000 * 833) / 10000),
        },
      });
    });
    console.log(`  ${slug}: done — 5 calls, 2 interviews, 1 placement logged as ${rec.name}`);
  } finally {
    await db.$disconnect();
  }
}

const main = new PrismaClient({ datasources: { db: { url: MAIN_URL } } });
let slugs = ["main"];
try {
  const rows = await main.agency.findMany({ where: { active: true } });
  slugs = slugs.concat(rows.map((a) => a.slug).filter((s) => /^[a-z][a-z0-9]{1,29}$/.test(s)));
} catch { /* no Agency table yet: main only */ }
await main.$disconnect();

console.log("Demo recruiter activity:");
let failed = 0;
for (const s of slugs) {
  try { await seed(s); } catch (e) { failed++; console.error(`  ${s}: FAILED — ${e?.message || e}`); }
}
process.exit(failed && failed === slugs.length ? 1 : 0);
