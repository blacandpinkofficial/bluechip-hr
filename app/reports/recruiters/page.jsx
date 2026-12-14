"use client";
// Recruiter calls — the owner's view of every recruiter, any day, week or month.
//
// Everyone: a day-by-day grid, one column per recruiter (calls, interviews).
// Click a recruiter (chip, column head or a cell) to see only them: their
// numbers per day, and under each day the actual calls dialled, interviews
// booked and placements. Day / Week (last 7 days) / Month (any month).
// Owner only — the API refuses everyone else.

import { useCallback, useEffect, useMemo, useState } from "react";
import Shell from "@/components/Shell";
import { ROLE_LABELS } from "@/lib/roles";

const PERIODS = [
  { key: "day", label: "Day" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
];

const OUTCOME = {
  connected: ["Connected", "bg-emerald-100 text-emerald-800"],
  "no-answer": ["No answer", "bg-slate-100 text-slate-700"],
  busy: ["Busy", "bg-slate-100 text-slate-700"],
  callback: ["Call back", "bg-sky-100 text-sky-800"],
  "not-interested": ["Not interested", "bg-amber-100 text-amber-900"],
  "wrong-number": ["Wrong number", "bg-red-100 text-red-800"],
};

const pad = (n) => String(n).padStart(2, "0");
function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function dayLabel(s, long = false) {
  const d = new Date(s + "T00:00:00");
  return d.toLocaleDateString("en-IN", long
    ? { weekday: "long", day: "numeric", month: "long", year: "numeric" }
    : { weekday: "short", day: "numeric", month: "short" });
}
function timeOf(x) {
  return new Date(x).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}
function dateTimeOf(x) {
  return new Date(x).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}
const rupees = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
const pct = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "—");

function Card({ label, value, note, tone = "" }) {
  return (
    <div className={"card p-4 " + tone}>
      <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-2xl font-semibold text-chip-900 tabular-nums mt-1">{value}</div>
      {note && <div className="text-xs text-slate-500 mt-0.5">{note}</div>}
    </div>
  );
}

export default function RecruiterCallsPage() {
  const [period, setPeriod] = useState("month");
  const [date, setDate] = useState(localToday());
  const [month, setMonth] = useState(localToday().slice(0, 7));
  const [rid, setRid] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState({}); // day → expanded
  const [hideEmpty, setHideEmpty] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const qs = new URLSearchParams({ period });
    if (period === "day") qs.set("date", date);
    if (period === "month") qs.set("month", month);
    if (rid) qs.set("recruiter", rid);
    try {
      const r = await fetch(`/api/reports/recruiters?${qs}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(r.status === 403 ? "Only the owner can see this report." : j.error || "Could not load the report.");
        setData(null);
      } else setData(j);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, [period, date, month, rid]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setOpen({}); }, [period, date, month, rid]);

  const recruiters = data?.recruiters || [];
  const me = recruiters.find((r) => r.id === rid);
  const sum = me ? me.totals : data?.team;
  const daily = (data?.daily || []).filter((d) => !hideEmpty || (rid ? d.by[rid] : d.total.calls + d.total.interviews + d.total.cvs + d.total.placements));

  // The recruiter's calls / interviews / placements grouped by day.
  const byDay = useMemo(() => {
    const m = {};
    const det = data?.detail;
    if (!det) return m;
    const get = (d) => (m[d] ||= { calls: [], interviews: [], placements: [] });
    det.calls.forEach((c) => get(c.day).calls.push(c));
    det.interviews.forEach((i) => get(i.day).interviews.push(i));
    det.placements.forEach((p) => get(p.day).placements.push(p));
    return m;
  }, [data]);

  function pickCell(recruiterId, day) {
    setRid(recruiterId);
    setPeriod("day");
    setDate(day);
  }

  const rangeText = data
    ? period === "day" ? dayLabel(data.from, true)
    : period === "week" ? `Last 7 days · ${dayLabel(data.from)} – ${dayLabel(data.to)}`
    : new Date(data.from + "T00:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" })
    : "";

  return (
    <Shell title="Recruiter calls" subtitle="Every recruiter's calls, interviews and placements — any day, the last week, or any month.">
      {/* ── controls ─────────────────────────────────────────────────────── */}
      <div className="card p-3 mb-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden">
          {PERIODS.map((p) => (
            <button key={p.key} onClick={() => setPeriod(p.key)}
              className={"px-4 py-1.5 text-sm " + (period === p.key ? "bg-chip-700 text-white" : "bg-white text-slate-600 hover:bg-slate-50")}>
              {p.label}
            </button>
          ))}
        </div>
        {period === "day" && (
          <input type="date" value={date} max={localToday()} onChange={(e) => e.target.value && setDate(e.target.value)}
            className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
        )}
        {period === "month" && (
          <input type="month" value={month} max={localToday().slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
        )}
        <span className="text-sm font-medium text-chip-900">{rangeText}</span>
        {period !== "day" && (
          <label className="ml-auto flex items-center gap-2 text-xs text-slate-500">
            <input type="checkbox" checked={hideEmpty} onChange={(e) => setHideEmpty(e.target.checked)} />
            Hide days with nothing logged
          </label>
        )}
      </div>

      {/* ── who ──────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-2 mb-4">
        <button onClick={() => setRid("")}
          className={"rounded-full px-3 py-1 text-sm border " + (!rid ? "bg-chip-700 text-white border-chip-700" : "bg-white border-slate-300 text-slate-600 hover:bg-slate-50")}>
          Everyone
        </button>
        {recruiters.map((r) => (
          <button key={r.id} onClick={() => setRid(r.id)}
            className={"rounded-full px-3 py-1 text-sm border " + (rid === r.id ? "bg-chip-700 text-white border-chip-700" : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50")}>
            {r.name}
            <span className={"ml-1.5 text-xs tabular-nums " + (rid === r.id ? "text-white/80" : "text-slate-400")}>{r.totals.calls}</span>
            {!r.active && <span className="ml-1 text-[10px] opacity-70">(left)</span>}
          </button>
        ))}
      </div>

      {error && <div role="alert" className="card border-red-200 bg-red-50 p-3 text-sm text-red-800 mb-4">{error}</div>}

      {loading && !data ? (
        <div className="card p-10 text-center text-slate-400">Loading…</div>
      ) : data && (
        <>
          {/* ── headline numbers ───────────────────────────────────────── */}
          <div className="text-sm text-slate-500 mb-2">
            {me ? <><span className="font-medium text-chip-900">{me.name}</span> · {ROLE_LABELS?.[me.role] || me.role}</> : "Whole team"}
            {loading && <span className="ml-2 text-slate-400">updating…</span>}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-5">
            <Card label="Calls dialled" value={sum.calls} />
            <Card label="Connected" value={sum.connected} note={`${pct(sum.connected, sum.calls)} of calls`} />
            <Card label="No answer / busy" value={sum.noAnswer} note={`${sum.callbacks} asked to call back`} />
            <Card label="CVs sent" value={sum.cvs} />
            <Card label="Interviews scheduled" value={sum.interviews} note={`${sum.selected} selected`} />
            <Card label="Placements" value={sum.placements} note={sum.revenue ? rupees(sum.revenue) : "joined in this period"} />
          </div>

          {!rid ? (
            /* ── everyone: days × recruiters ─────────────────────────── */
            recruiters.length === 0 ? (
              <div className="card p-10 text-center text-slate-500">No recruiters yet. Add them under People.</div>
            ) : (
              <div className="card overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="text-left font-medium px-3 py-2 sticky left-0 bg-slate-50">Day</th>
                      {recruiters.map((r) => (
                        <th key={r.id} className="px-3 py-2 font-medium text-center whitespace-nowrap">
                          <button onClick={() => setRid(r.id)} className="hover:text-chip-700 underline-offset-2 hover:underline">{r.name}</button>
                        </th>
                      ))}
                      <th className="px-3 py-2 font-medium text-center bg-slate-100">Team</th>
                    </tr>
                  </thead>
                  <tbody>
                    {daily.map((d) => (
                      <tr key={d.date} className={"border-t border-slate-100 " + (d.date === data.today ? "bg-chip-50/40" : "")}>
                        <td className="px-3 py-2 whitespace-nowrap sticky left-0 bg-white">
                          {dayLabel(d.date)}{d.date === data.today && <span className="ml-1 text-[10px] text-chip-700">today</span>}
                        </td>
                        {recruiters.map((r) => {
                          const b = d.by[r.id];
                          return (
                            <td key={r.id} className="px-2 py-1.5 text-center">
                              {b ? (
                                <button onClick={() => pickCell(r.id, d.date)} title={`${r.name} on ${dayLabel(d.date)} — click for the calls`}
                                  className="w-full rounded-md px-2 py-1 hover:bg-chip-50 border border-transparent hover:border-chip-200">
                                  <div className="font-semibold tabular-nums text-chip-900">{b.calls}</div>
                                  <div className="text-[11px] text-slate-500 whitespace-nowrap">
                                    {b.connected} conn{b.interviews ? ` · ${b.interviews} int` : ""}{b.placements ? ` · ${b.placements} placed` : ""}
                                  </div>
                                </button>
                              ) : <span className="text-slate-300">·</span>}
                            </td>
                          );
                        })}
                        <td className="px-3 py-2 text-center bg-slate-50 tabular-nums">
                          <div className="font-semibold">{d.total.calls}</div>
                          {d.total.interviews > 0 && <div className="text-[11px] text-slate-500">{d.total.interviews} int</div>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-100 border-t border-slate-200 font-medium">
                    <tr>
                      <td className="px-3 py-2 sticky left-0 bg-slate-100">Total</td>
                      {recruiters.map((r) => (
                        <td key={r.id} className="px-3 py-2 text-center tabular-nums">
                          <div>{r.totals.calls} calls</div>
                          <div className="text-[11px] text-slate-500 font-normal">{r.totals.interviews} int · {r.totals.placements} placed</div>
                        </td>
                      ))}
                      <td className="px-3 py-2 text-center tabular-nums">{data.team.calls}</td>
                    </tr>
                  </tfoot>
                </table>
                <div className="px-3 py-2 text-xs text-slate-500 border-t border-slate-100">
                  Big number = calls dialled. Click a recruiter's name for their month, or a cell for that day's calls.
                </div>
              </div>
            )
          ) : (
            /* ── one recruiter: day by day, each day opens to the calls ── */
            <div className="card overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    {["Day", "Calls", "Connected", "No answer", "Call back", "Not interested", "CVs sent", "Interviews", "Placements", ""].map((h) => (
                      <th key={h} className={"px-3 py-2 font-medium " + (h === "Day" ? "text-left" : "text-center")}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {daily.map((d) => {
                    const b = d.by[rid];
                    const isOpen = period === "day" || open[d.date];
                    const items = byDay[d.date];
                    return (
                      <FragmentRows key={d.date}>
                        <tr onClick={() => b && setOpen((o) => ({ ...o, [d.date]: !o[d.date] }))}
                          className={"border-t border-slate-100 " + (b ? "cursor-pointer hover:bg-slate-50" : "text-slate-400")}>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {dayLabel(d.date)}{d.date === data.today && <span className="ml-1 text-[10px] text-chip-700">today</span>}
                          </td>
                          {b ? (
                            <>
                              <td className="px-3 py-2 text-center font-semibold tabular-nums">{b.calls}</td>
                              <td className="px-3 py-2 text-center tabular-nums">{b.connected}</td>
                              <td className="px-3 py-2 text-center tabular-nums">{b.noAnswer}</td>
                              <td className="px-3 py-2 text-center tabular-nums">{b.callbacks}</td>
                              <td className="px-3 py-2 text-center tabular-nums">{b.notInterested}</td>
                              <td className="px-3 py-2 text-center tabular-nums">{b.cvs}</td>
                              <td className="px-3 py-2 text-center tabular-nums">{b.interviews}</td>
                              <td className="px-3 py-2 text-center tabular-nums">{b.placements}</td>
                              <td className="px-3 py-2 text-right text-xs text-chip-700">{period !== "day" && (isOpen ? "Hide" : "Show calls")}</td>
                            </>
                          ) : <td colSpan={9} className="px-3 py-2 text-xs">Nothing logged</td>}
                        </tr>
                        {b && isOpen && (
                          <tr className="bg-slate-50/60">
                            <td colSpan={10} className="px-4 py-3">
                              <DayDetail items={items} />
                            </td>
                          </tr>
                        )}
                      </FragmentRows>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Shell>
  );
}

function FragmentRows({ children }) {
  return <>{children}</>;
}

function DayDetail({ items }) {
  if (!items) return <div className="text-sm text-slate-500">Nothing logged.</div>;
  const { calls, interviews, placements } = items;
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <div>
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Calls dialled ({calls.length})</div>
        {calls.length === 0 ? <div className="text-sm text-slate-400">None.</div> : (
          <ul className="divide-y divide-slate-200 bg-white rounded-md border border-slate-200">
            {calls.map((c) => {
              const [lbl, tone] = OUTCOME[c.outcome] || [c.outcome, "bg-slate-100 text-slate-700"];
              return (
                <li key={c.id} className="px-3 py-1.5 text-sm flex flex-wrap items-center gap-x-3 gap-y-0.5">
                  <span className="text-slate-500 tabular-nums w-16">{timeOf(c.calledAt)}</span>
                  <span className="font-medium">{c.candidate?.name || "—"}</span>
                  <span className="text-slate-400 tabular-nums">{c.candidate?.phone}</span>
                  <span className={"rounded px-1.5 py-0.5 text-[11px] " + tone}>{lbl}</span>
                  {c.followUpAt && <span className="text-[11px] text-sky-700">call back {dateTimeOf(c.followUpAt)}</span>}
                  {c.notes && <span className="basis-full text-xs text-slate-500 pl-16">{c.notes}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="space-y-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Interviews scheduled ({interviews.length})</div>
          {interviews.length === 0 ? <div className="text-sm text-slate-400">None.</div> : (
            <ul className="divide-y divide-slate-200 bg-white rounded-md border border-slate-200">
              {interviews.map((i) => (
                <li key={i.id} className="px-3 py-1.5 text-sm">
                  <span className="font-medium">{i.candidate?.name}</span>
                  <span className="text-slate-500"> → {i.designation}{i.clientName ? `, ${i.clientName}` : ""}</span>
                  <div className="text-xs text-slate-500">
                    For {dateTimeOf(i.scheduledAt)} · {i.mode} · round {i.round || 1}{i.outcome && i.outcome !== "pending" ? ` · ${i.outcome}` : ""}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Placements ({placements.length})</div>
          {placements.length === 0 ? <div className="text-sm text-slate-400">None.</div> : (
            <ul className="divide-y divide-slate-200 bg-white rounded-md border border-slate-200">
              {placements.map((p) => (
                <li key={p.id} className="px-3 py-1.5 text-sm">
                  <span className="font-medium">{p.candidateName}</span>
                  <span className="text-slate-500"> → {p.designation}{p.clientName ? `, ${p.clientName}` : ""}</span>
                  <div className="text-xs text-slate-500">
                    {p.joinedOn ? "Joined" : "Selected"}{p.dropped ? " · dropped" : ""} · {rupees(p.revenue)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
