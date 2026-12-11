// /api/sales-leads — companies seen hiring (job-leads.csv from the scraper, or typed in).
//   GET    ?status=&category=&area=&q=&mine=1   list (recruiters see only leads assigned to them)
//   POST   multipart file=job-leads.csv|.xlsx   import (team leader and above); re-import skips duplicates
//   POST   JSON {company, title, ...}            add one by hand
//   PATCH  {id, status?, assignedToId?, notes?, phone?, contactName?}
import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { requireCapability, can } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUSES = ["new", "called", "interested", "not-interested", "client"];
const s = (v, n = 300) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n) || null;

export async function GET(req) {
  const gate = await requireCapability("client.read");
  if (!gate.ok) return gate.response;
  const u = new URL(req.url).searchParams;
  const desk = can(gate.user.role, "report.desk");
  const where = {
    ...(u.get("status") ? { status: u.get("status") } : {}),
    ...(u.get("category") ? { category: u.get("category") } : {}),
    ...(u.get("area") ? { area: { contains: u.get("area"), mode: "insensitive" } } : {}),
    ...(u.get("q") ? { OR: [{ company: { contains: u.get("q"), mode: "insensitive" } }, { title: { contains: u.get("q"), mode: "insensitive" } }] } : {}),
    ...(!desk || u.get("mine") ? { assignedToId: gate.user.id } : {}),
  };
  const [leads, cats, team] = await Promise.all([
    prisma.salesLead.findMany({ where, orderBy: [{ status: "asc" }, { updatedAt: "desc" }], take: 500 }),
    prisma.salesLead.groupBy({ by: ["category"], _count: true }),
    desk ? prisma.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
  ]);
  return NextResponse.json({ leads, categories: cats.map((c) => ({ name: c.category || "Other", count: c._count })), team, canAssign: desk, canImport: can(gate.user.role, "import.run") });
}

export async function POST(req) {
  const ct = req.headers.get("content-type") || "";
  if (ct.includes("multipart/form-data")) {
    const gate = await requireCapability("import.run");
    if (!gate.ok) return gate.response;
    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") return NextResponse.json({ error: "Choose the job-leads.csv file first." }, { status: 400 });
    if (file.size > 10 * 1024 * 1024) return NextResponse.json({ error: "That file is over 10 MB." }, { status: 400 });
    let rows;
    try {
      const wb = XLSX.read(Buffer.from(await file.arrayBuffer()), { type: "buffer", raw: false });
      rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
    } catch { return NextResponse.json({ error: "Could not read that file. Use the job-leads.csv the scraper made." }, { status: 400 }); }
    const norm = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toLowerCase().replace(/[^a-z]/g, ""), v]));
    let added = 0, skipped = 0, bad = 0;
    for (const r0 of rows) {
      const r = norm(r0);
      const company = s(r.company, 200), title = s(r.title || r.role, 200), area = s(r.area, 100) || "";
      if (!company || !title) { bad++; continue; }
      try {
        await prisma.salesLead.create({ data: { company, title, area, category: s(r.category, 60), location: s(r.location), salary: s(r.salary, 100), posted: s(r.posted, 60), source: s(r.source, 40), url: s(r.url, 1000) } });
        added++;
      } catch (e) { if (e?.code === "P2002") skipped++; else bad++; }
    }
    return NextResponse.json({ ok: true, added, skipped, bad, message: `${added} new leads, ${skipped} already on the list${bad ? `, ${bad} rows unreadable` : ""}.` });
  }
  const gate = await requireCapability("client.read");
  if (!gate.ok) return gate.response;
  const b = await req.json().catch(() => ({}));
  const company = s(b.company, 200), title = s(b.title, 200);
  if (!company || !title) return NextResponse.json({ error: "Company and role are needed." }, { status: 400 });
  try {
    const lead = await prisma.salesLead.create({ data: { company, title, area: s(b.area, 100) || "", category: s(b.category, 60), phone: s(b.phone, 20), contactName: s(b.contactName, 100), notes: s(b.notes, 2000), source: "manual", assignedToId: gate.user.id } });
    return NextResponse.json({ lead }, { status: 201 });
  } catch (e) {
    if (e?.code === "P2002") return NextResponse.json({ error: "That company and role is already on the list." }, { status: 409 });
    throw e;
  }
}

export async function PATCH(req) {
  const gate = await requireCapability("client.read");
  if (!gate.ok) return gate.response;
  const b = await req.json().catch(() => ({}));
  const lead = b.id ? await prisma.salesLead.findUnique({ where: { id: String(b.id) } }) : null;
  if (!lead) return NextResponse.json({ error: "Which lead?" }, { status: 400 });
  const desk = can(gate.user.role, "report.desk");
  if (!desk && lead.assignedToId !== gate.user.id) return NextResponse.json({ error: "This lead is assigned to someone else." }, { status: 403 });
  const data = {};
  if (b.assignedToId !== undefined) {
    if (!desk) return NextResponse.json({ error: "Only a team leader or manager can assign leads." }, { status: 403 });
    data.assignedToId = b.assignedToId ? String(b.assignedToId) : null;
  }
  if (b.notes !== undefined) data.notes = s(b.notes, 2000);
  if (b.phone !== undefined) data.phone = s(b.phone, 20);
  if (b.contactName !== undefined) data.contactName = s(b.contactName, 100);
  if (b.status !== undefined) {
    if (!STATUSES.includes(b.status)) return NextResponse.json({ error: `Status must be one of: ${STATUSES.join(", ")}` }, { status: 400 });
    data.status = b.status;
    if (b.status === "client" && !lead.clientId) {
      if (!can(gate.user.role, "client.write")) return NextResponse.json({ error: "Ask your team leader to mark this as a client." }, { status: 403 });
      const existing = await prisma.client.findFirst({ where: { name: { equals: lead.company, mode: "insensitive" } } });
      const client = existing || await prisma.client.create({ data: { name: lead.company, city: lead.area || null, hrName: lead.contactName || null, hrPhone: lead.phone || null } });
      data.clientId = client.id;
    }
  }
  const updated = await prisma.salesLead.update({ where: { id: lead.id }, data });
  return NextResponse.json({ lead: updated });
}
