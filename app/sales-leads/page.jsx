"use client";
// /sales-leads — companies seen hiring on job boards. Load the scraper's
// job-leads.csv, filter by category/area, assign each company to a recruiter
// to call, and move it new → called → interested → client.
import { useEffect, useState, useCallback } from "react";

const STATUSES = [["new", "New"], ["called", "Called"], ["interested", "Interested"], ["not-interested", "Not interested"], ["client", "Client ✓"]];

export default function SalesLeads() {
  const [data, setData] = useState(null);
  const [f, setF] = useState({ status: "", category: "", area: "", q: "", mine: "" });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
    const r = await fetch(`/api/sales-leads?${qs}`);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error || "Could not load the leads.");
    setData(j);
  }, [f]);
  useEffect(() => { load(); }, [load]);

  async function upload(e) {
    const file = e.target.files?.[0]; if (!file) return;
    setBusy(true); setErr(""); setMsg("");
    const fd = new FormData(); fd.append("file", file);
    const r = await fetch("/api/sales-leads", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    setBusy(false); e.target.value = "";
    if (!r.ok) return setErr(j.error || "Upload failed.");
    setMsg(j.message); load();
  }

  async function patch(id, body) {
    setErr("");
    const r = await fetch("/api/sales-leads", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, ...body }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error || "Did not save.");
    setData((d) => ({ ...d, leads: d.leads.map((l) => (l.id === id ? j.lead : l)) }));
    if (body.status === "client") setMsg(`${j.lead.company} is now a client — add the opening under Requirements.`);
  }

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const leads = data?.leads || [];

  return (
    <div className="mx-auto max-w-6xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Hiring leads</h1>
          <p className="text-sm text-slate-500">Companies seen hiring on job boards. Call them and offer UngalPro HR.</p>
        </div>
        {data?.canImport && (
          <label className="btn-primary cursor-pointer">
            {busy ? "Loading…" : "Upload job-leads.csv"}
            <input type="file" accept=".csv,.xlsx" className="hidden" onChange={upload} disabled={busy} />
          </label>
        )}
      </div>

      {msg && <div role="status" className="mt-3 rounded border border-emerald-200 bg-emerald-50 p-2 text-sm text-emerald-900">{msg}</div>}
      {err && <div role="alert" className="mt-3 rounded border border-red-200 bg-red-50 p-2 text-sm text-red-800">{err}</div>}

      <div className="card mt-4 grid gap-2 p-3 sm:grid-cols-5">
        <input className="input" placeholder="Search company or role" value={f.q} onChange={set("q")} />
        <select className="input" value={f.category} onChange={set("category")}>
          <option value="">All categories</option>
          {(data?.categories || []).map((c) => <option key={c.name} value={c.name === "Other" ? "Other" : c.name}>{c.name} ({c.count})</option>)}
        </select>
        <input className="input" placeholder="Area (e.g. OMR)" value={f.area} onChange={set("area")} />
        <select className="input" value={f.status} onChange={set("status")}>
          <option value="">Any status</option>
          {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {data?.canAssign ? (
          <select className="input" value={f.mine} onChange={set("mine")}>
            <option value="">Everyone's</option><option value="1">Assigned to me</option>
          </select>
        ) : <div className="self-center text-sm text-slate-500">Leads assigned to you</div>}
      </div>

      <p className="mt-3 text-sm text-slate-500">{data ? `${leads.length} lead${leads.length === 1 ? "" : "s"}` : "Loading…"}</p>

      <ul className="mt-2 space-y-2">
        {leads.map((l) => (
          <li key={l.id} className="card p-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold">{l.company}</div>
                <div className="text-sm text-slate-700">{l.title}</div>
                <div className="text-xs text-slate-500">
                  {[l.category, l.area, l.salary, l.posted && `posted ${l.posted}`, l.source].filter(Boolean).join(" · ")}
                  {l.url && <> · <a className="underline" href={l.url} target="_blank" rel="noopener noreferrer">ad ›</a></>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {data.canAssign && (
                  <select className="input py-1 text-sm" value={l.assignedToId || ""} onChange={(e) => patch(l.id, { assignedToId: e.target.value })}>
                    <option value="">— assign —</option>
                    {data.team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                )}
                <select className="input py-1 text-sm" value={l.status} onChange={(e) => patch(l.id, { status: e.target.value })}>
                  {STATUSES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              </div>
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              <input className="input py-1 text-sm" placeholder="HR name" defaultValue={l.contactName || ""} onBlur={(e) => e.target.value !== (l.contactName || "") && patch(l.id, { contactName: e.target.value })} />
              <input className="input py-1 text-sm" placeholder="HR phone" inputMode="tel" defaultValue={l.phone || ""} onBlur={(e) => e.target.value !== (l.phone || "") && patch(l.id, { phone: e.target.value })} />
              <input className="input py-1 text-sm" placeholder="Notes from the call" defaultValue={l.notes || ""} onBlur={(e) => e.target.value !== (l.notes || "") && patch(l.id, { notes: e.target.value })} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
