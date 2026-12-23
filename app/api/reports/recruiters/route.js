// GET /api/reports/recruiters — the owner's view of every recruiter's numbers.
//
//   ?period=day&date=2026-12-14        one day
//   ?period=week                       the last 7 days, ending today
//   ?period=month&month=2026-06        a whole calendar month
//   &recruiter=<userId>                one recruiter: adds their call log,
//                                      interviews and placements for the range
//
// OWNER ONLY (report.recruiters). Every figure is a count of rows that already
// exist. Days are IST working days, midnight to midnight.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCapability } from "@/lib/auth";
import { istDay, istDateString, IST_OFFSET_MIN } from "@/lib/day";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MS_DAY = 86400000;
const DESK_ROLES = ["recruiter", "team_leader"];

function parseDay(raw) {
  const s = String(raw || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d));
  return day.toISOString().slice(0, 10) === s ? day : null;
}

function blank() {
  return { calls: 0, connected: 0, noAnswer: 0, callbacks: 0, notInterested: 0, cvs: 0, interviews: 0, attended:0, selected: 0, placements: 0, revenue: 0 };
}

export async function GET(req) {
  const gate = await requireCapability("report.recruiters");
  if (!gate.ok) return gate.response;

  try {
    const url = new URL(req.url);
    const period = ["day", "week", "month"].includes(url.searchParams.get("period"))
      ? url.searchParams.get("period")
      : "month";
    const today = istDay();

    // ── the range, as IST day labels [first, last] ──────────────────────────
    let first, last, label;
    if (period === "day") {
      const asked = url.searchParams.get("date");
      const d = asked ? parseDay(asked) : today;
      if (!d) return NextResponse.json({ error: "Date must look like 2026-12-14." }, { status: 400 });
      first = last = d;
    } else if (period === "week") {
      last = today;
      first = new Date(today.getTime() - 6 * MS_DAY);
    } else {
      const raw = url.searchParams.get("month") || istDateString().slice(0, 7);
      const [y, m] = raw.split("-").map(Number);
      if (!y || !m || m < 1 || m > 12) {
        return NextResponse.json({ error: "Month must look like 2026-06." }, { status: 400 });
      }
      first = new Date(Date.UTC(y, m - 1, 1));
      last = new Date(Date.UTC(y, m, 0));
    }
    // Labels are UTC midnights; the IST day itself starts 5h30 earlier.
    const start = new Date(first.getTime() - IST_OFFSET_MIN * 60000);
    const end = new Date(last.getTime() + MS_DAY - IST_OFFSET_MIN * 60000);
    const inRange = { gte: start, lt: end };

    const days = [];
    for (let t = last.getTime(); t >= first.getTime(); t -= MS_DAY) {
      days.push(new Date(t).toISOString().slice(0, 10)); // newest first
    }

    const [users, calls, subs, interviews, joinings, selections] = await Promise.all([
      prisma.user.findMany({
        select: { id: true, name: true, role: true, active: true },
        orderBy: { name: "asc" },
      }),
      prisma.candidateCall.findMany({
        where: { calledAt: inRange },
        select: { userId: true, calledAt: true, outcome: true },
        take: 50000,
      }),
      prisma.submission.findMany({
        where: { sentAt: inRange },
        select: { sentById: true, sentAt: true },
        take: 20000,
      }),
      // "Interviews scheduled" = interviews BOOKED in the range, credited to
      // whoever booked them (or, for old rows without that, the candidate's owner).
      prisma.interview.findMany({
where:{OR:[{createdAt:inRange},{scheduledAt:inRange,attended:true}]},
select:{createdById:true,createdAt:true,scheduledAt:true,attended:true,candidate:{select:{ownerId:true}}},
        take: 20000,
      }),
      prisma.placement.findMany({
        where: { joinedOn: inRange, droppedOn: null },
        select: { recruiterId: true, joinedOn: true, revenue: true },
        take: 5000,
      }),
      prisma.placement.findMany({
        where: { selectedOn: inRange },
        select: { recruiterId: true, selectedOn: true },
        take: 5000,
      }),
    ]);

    // ── group: per recruiter (totals) and per day per recruiter ─────────────
    const totals = new Map();
    const grid = new Map(); // "YYYY-MM-DD" → Map(userId → bucket)
    const hit = (uid, at) => {
      const key = uid || "unassigned";
      if (!totals.has(key)) totals.set(key, blank());
      const dk = istDateString(at);
      if (!grid.has(dk)) grid.set(dk, new Map());
      const g = grid.get(dk);
      if (!g.has(key)) g.set(key, blank());
      return [totals.get(key), g.get(key)];
    };

    for (const c of calls) {
      for (const b of hit(c.userId, c.calledAt)) {
        b.calls += 1;
        if (c.outcome === "connected") b.connected += 1;
        else if (c.outcome === "no-answer" || c.outcome === "busy") b.noAnswer += 1;
        else if (c.outcome === "callback") b.callbacks += 1;
        else if (c.outcome === "not-interested") b.notInterested += 1;
      }
    }
    for (const s of subs) for (const b of hit(s.sentById, s.sentAt)) b.cvs += 1;
    for (const i of interviews) {
const inside=d=>d>=inRange.gte && (inRange.lt?d<inRange.lt:d<=inRange.lte);
if(inside(i.createdAt))for(const b of hit(i.createdById||i.candidate?.ownerId,i.createdAt))b.interviews++;
if(i.attended&&inside(i.scheduledAt))for(const b of hit(i.createdById||i.candidate?.ownerId,i.scheduledAt))b.attended++;
    }
    for (const p of selections) for (const b of hit(p.recruiterId, p.selectedOn)) b.selected += 1;
    for (const p of joinings) {
      for (const b of hit(p.recruiterId, p.joinedOn)) {
        b.placements += 1;
        b.revenue += p.revenue || 0;
      }
    }

    // Who gets a column: every active recruiter / team leader, plus anyone
    // else (a manager, a since-deactivated recruiter) who has work in range.
    const recruiters = users
      .filter((u) => (u.active && DESK_ROLES.includes(u.role)) || totals.has(u.id))
      .map((u) => ({ id: u.id, name: u.name, role: u.role, active: u.active, totals: totals.get(u.id) || blank() }))
      .sort((a, b) => b.totals.calls - a.totals.calls || a.name.localeCompare(b.name));

    const team = blank();
    for (const r of recruiters) for (const k of Object.keys(team)) team[k] += r.totals[k];

    const daily = days.map((d) => {
      const g = grid.get(d) || new Map();
      const by = {};
      for (const r of recruiters) if (g.has(r.id)) by[r.id] = g.get(r.id);
      const total = blank();
      for (const b of Object.values(by)) for (const k of Object.keys(total)) total[k] += b[k];
      return { date: d, by, total };
    });

    // ── one recruiter: the actual calls, interviews and placements ──────────
    let detail = null;
    const rid = url.searchParams.get("recruiter");
    if (rid && recruiters.some((r) => r.id === rid)) {
      const [callLog, ivs, pls] = await Promise.all([
        prisma.candidateCall.findMany({
          where: { userId: rid, calledAt: inRange },
          orderBy: { calledAt: "desc" },
          take: 2000,
          select: {
            id: true, calledAt: true, outcome: true, notes: true, followUpAt: true,
            candidate: { select: { id: true, name: true, phone: true } },
          },
        }),
        prisma.interview.findMany({
          where: {
            createdAt: inRange,
            OR: [{ createdById: rid }, { createdById: null, candidate: { ownerId: rid } }],
          },
          orderBy: { createdAt: "desc" },
          take: 1000,
          select: {
            id: true, createdAt: true, scheduledAt: true, mode: true, round: true, outcome: true,
            candidate: { select: { id: true, name: true, phone: true } },
            requirement: { select: { designation: true, client: { select: { name: true } } } },
          },
        }),
        prisma.placement.findMany({
          where: { recruiterId: rid, OR: [{ joinedOn: inRange }, { selectedOn: inRange }] },
          orderBy: { selectedOn: "desc" },
          take: 500,
          select: {
            id: true, selectedOn: true, joinedOn: true, droppedOn: true, designation: true, revenue: true,
            candidate: { select: { name: true } },
            client: { select: { name: true } },
          },
        }),
      ]);
      detail = {
        recruiterId: rid,
        calls: callLog.map((c) => ({ ...c, day: istDateString(c.calledAt) })),
        interviews: ivs.map((i) => ({
          id: i.id, day: istDateString(i.createdAt), bookedAt: i.createdAt, scheduledAt: i.scheduledAt,
          mode: i.mode, round: i.round, outcome: i.outcome, candidate: i.candidate,
          designation: i.requirement?.designation, clientName: i.requirement?.client?.name,
        })),
        placements: pls.map((p) => ({
          id: p.id, day: istDateString(p.joinedOn || p.selectedOn), selectedOn: p.selectedOn, joinedOn: p.joinedOn,
          dropped: !!p.droppedOn, designation: p.designation, revenue: p.revenue,
          candidateName: p.candidate?.name, clientName: p.client?.name,
        })),
      };
    }

    return NextResponse.json({
      period,
      from: first.toISOString().slice(0, 10),
      to: last.toISOString().slice(0, 10),
      today: today.toISOString().slice(0, 10),
      recruiters,
      team,
      daily,
      detail,
    });
  } catch (e) {
    console.error("[GET /api/reports/recruiters]", e?.message || e);
    return NextResponse.json({ error: "Could not build the report." }, { status: 500 });
  }
}
