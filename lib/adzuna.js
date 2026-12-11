// lib/adzuna.js — pulls public job ads for Chennai / Tamil Nadu from Adzuna's
// official API into ExternalJob, to show on the careers page as "Jobs by Adzuna".
//
// Off until ADZUNA_APP_ID and ADZUNA_APP_KEY are in the server .env
// (SET-ADZUNA-KEYS.bat). Adzuna's terms: each listing shown must carry the
// "Adzuna" label linking to adzuna.in; commercial use gets a 14-day trial and
// then needs a licence from Adzuna. Removing the keys turns the feed off and
// the next refresh clears the stored ads (their terms require removal).
//
// Budget: one call per search per day (default 6 searches → ~180 calls a month).
import { prisma } from "@/lib/prisma";

const DEFAULT_SEARCHES = ["telecaller", "customer support", "bpo", "data entry", "sales executive", "accountant"];
const KEEP_DAYS = 30;
const REFRESH_HOURS = 20;

export function adzunaEnabled() {
  return !!(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY);
}

function searches() {
  const s = String(process.env.ADZUNA_SEARCHES || "").split("|").map((x) => x.trim()).filter(Boolean);
  return s.length ? s.slice(0, 15) : DEFAULT_SEARCHES;
}
const WHERE = () => process.env.ADZUNA_WHERE || "Chennai";

/** One Adzuna result → ExternalJob fields. Pure, so it can be tested. */
export function mapAdzuna(r) {
  if (!r || !r.id || !r.title || !r.redirect_url) return null;
  const strip = (t) => String(t || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
  const int = (n) => (Number.isFinite(Number(n)) && Number(n) > 0 && Number(n) < 2e9 ? Math.round(Number(n)) : null);
  return {
    source: "adzuna",
    sourceId: String(r.id),
    title: strip(r.title).slice(0, 200),
    company: strip(r.company?.display_name).slice(0, 200) || null,
    location: strip(r.location?.display_name).slice(0, 200) || null,
    category: strip(r.category?.label).slice(0, 100) || null,
    salaryMin: int(r.salary_min),
    salaryMax: int(r.salary_max),
    salaryPredicted: String(r.salary_is_predicted) === "1",
    description: strip(r.description).slice(0, 500) || null,
    url: String(r.redirect_url).slice(0, 1000),
    postedAt: r.created ? new Date(r.created) : null,
  };
}

/** Fetch every search once, upsert, drop stale rows. Returns a short report. */
export async function refreshAdzuna({ fetchImpl = fetch } = {}) {
  if (!adzunaEnabled()) {
    const gone = await prisma.externalJob.deleteMany({ where: { source: "adzuna" } });
    return { enabled: false, removed: gone.count };
  }
  const id = encodeURIComponent(process.env.ADZUNA_APP_ID);
  const key = encodeURIComponent(process.env.ADZUNA_APP_KEY);
  let saved = 0; const errors = [];
  for (const what of searches()) {
    const url = `https://api.adzuna.com/v1/api/jobs/in/search/1?app_id=${id}&app_key=${key}` +
      `&results_per_page=50&max_days_old=30&sort_by=date&what=${encodeURIComponent(what)}&where=${encodeURIComponent(WHERE())}`;
    try {
      const res = await fetchImpl(url, { headers: { Accept: "application/json" } });
      if (!res.ok) { errors.push(`${what}: HTTP ${res.status}`); if (res.status === 401 || res.status === 429) break; continue; }
      const j = await res.json();
      for (const r of j.results || []) {
        const row = mapAdzuna(r);
        if (!row) continue;
        await prisma.externalJob.upsert({
          where: { source_sourceId: { source: row.source, sourceId: row.sourceId } },
          create: row,
          update: { ...row, fetchedAt: new Date() },
        });
        saved++;
      }
    } catch (e) {
      errors.push(`${what}: ${e?.message || e}`);
    }
  }
  const cutoff = new Date(Date.now() - KEEP_DAYS * 86400000);
  const old = await prisma.externalJob.deleteMany({ where: { source: "adzuna", fetchedAt: { lt: cutoff } } });
  return { enabled: true, saved, removed: old.count, errors };
}

// The careers page calls this. If the feed is on and nothing was fetched in the
// last REFRESH_HOURS, it starts a refresh in the background — so no server
// cron is needed. One refresh at a time per server process.
let running = null;
export async function maybeRefreshAdzuna() {
  try {
    if (running) return;
    const last = await prisma.externalJob.findFirst({ where: { source: "adzuna" }, orderBy: { fetchedAt: "desc" }, select: { fetchedAt: true } });
    const stale = !last || Date.now() - last.fetchedAt.getTime() > REFRESH_HOURS * 3600000;
    if (!adzunaEnabled() && !last) return;
    if (!adzunaEnabled() || stale) {
      running = refreshAdzuna()
        .then((r) => console.log("[adzuna]", JSON.stringify(r)))
        .catch((e) => console.error("[adzuna]", e?.message || e))
        .finally(() => { running = null; });
    }
  } catch (e) {
    console.error("[adzuna] check", e?.message || e);
  }
}

/** What the careers page shows. */
export async function externalJobs({ q = "", location = "", take = 30 } = {}) {
  if (!adzunaEnabled()) return [];
  return prisma.externalJob.findMany({
    where: {
      source: "adzuna",
      ...(location ? { location: { contains: location, mode: "insensitive" } } : {}),
      ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { company: { contains: q, mode: "insensitive" } }] } : {}),
    },
    orderBy: [{ postedAt: "desc" }, { fetchedAt: "desc" }],
    take,
  });
}
