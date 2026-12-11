// job-leads-scraper.mjs — collects public job ads (company, role, place, pay,
// link) from Indeed India and Naukri listing pages and saves them, sorted
// into categories, to job-leads.csv for UngalPro HR sales calls.
//
// NOT part of the UngalPro HR app. Run by hand:  node job-leads-scraper.mjs
// Needs Node 18+. No packages.
//
// Options (env): DELAY=seconds between pages (default 1, 0 = none), PAGES=max pages per search (default 0 = until results run out).
// Using it is at your own risk: Naukri's and Indeed's terms forbid automated
// collection, and they can block the connection or the account.

import fs from "fs";

const SEARCHES = ["telecaller", "customer support", "bpo voice", "non voice", "data entry", "sales executive", "accountant", "ar caller"];
const CITY = process.argv[2] || "Chennai";
const DELAY_MS = Math.max(0, Number(process.env.DELAY ?? 1)) * 1000, MAX_PAGES = Number(process.env.PAGES) || 1000;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slug = (s) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-");

// ── categories ────────────────────────────────────────────────────────────
const CATS = [
  ["Healthcare RCM", /\b(ar caller|rcm|medical (billing|coding)|denial|cpc|eligibility)\b/i],
  ["BPO Voice", /\b(voice|telecall|tele ?caller|call cent|inbound|outbound|customer (care|support|service)|cce|chat process)\b/i],
  ["Non-voice / Back office", /\b(non[- ]?voice|back ?office|backend|process associate|data (entry|processing)|mis|kyc)\b/i],
  ["Sales", /\b(sales|business development|bde|field|marketing executive|relationship (manager|executive))\b/i],
  ["Accounts", /\b(account|tally|gst|finance|audit|billing executive)\b/i],
  ["HR / Admin", /\b(hr|recruit|admin|front office|receptionist)\b/i],
];
export function category(title, extra = "") {
  const t = `${title} ${extra}`;
  for (const [name, re] of CATS) if (re.test(t)) return name;
  return "Other";
}
const AREAS = ["OMR", "Guindy", "Ambattur", "Porur", "Velachery", "Tambaram", "Perungudi", "Sholinganallur", "Siruseri", "Thoraipakkam", "T Nagar", "Nungambakkam", "Anna Nagar", "Vadapalani", "Egmore", "Adyar", "Chromepet", "Sriperumbudur", "Taramani", "Kodambakkam", "Mylapore", "Teynampet", "Ekkaduthangal", "Navalur", "Pallavaram"];
export function area(loc) {
  const l = String(loc || "");
  return AREAS.find((a) => l.toLowerCase().includes(a.toLowerCase())) || (l.split(/[,(]/)[0].trim() || CITY);
}

const BLOCK_RE = /captcha|are you a robot|verify you are human|access denied|request could not be satisfied|cf-chl|unusual traffic/i;
async function getPage(url) {
  await sleep(DELAY_MS);
  let res;
  try { res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "en-IN,en;q=0.9" } }); }
  catch (e) { return { stop: `network: ${e.message}` }; }
  const html = await res.text();
  if (res.status === 403 || res.status === 429) return { stop: `blocked (HTTP ${res.status})` };
  if (!res.ok) return { stop: `HTTP ${res.status}` };
  if (BLOCK_RE.test(html.slice(0, 20000)) && html.length < 60000) return { stop: "bot check / CAPTCHA page — stopping, not bypassing" };
  return { html };
}
const txt = (s) => String(s || "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

// ── Indeed: jobs are in a JSON blob (mosaic provider) inside the page ─────
function parseIndeed(html) {
  const m = html.match(/window\.mosaic\.providerData\["mosaic-provider-jobcards"\]\s*=\s*(\{.*?\});\s*\n/s);
  if (!m) return null;
  let data; try { data = JSON.parse(m[1]); } catch { return null; }
  const results = data?.metaData?.mosaicProviderJobCardsModel?.results || [];
  return results.map((r) => ({
    company: txt(r.company), title: txt(r.title || r.displayTitle), location: txt(r.formattedLocation),
    salary: txt(r.salarySnippet?.text || r.extractedSalary && `${r.extractedSalary.min}-${r.extractedSalary.max} ${r.extractedSalary.type}`),
    posted: txt(r.formattedRelativeTime), url: r.jobkey ? `https://in.indeed.com/viewjob?jk=${r.jobkey}` : "",
    snippet: txt(r.snippet),
  }));
}
async function indeed(what) {
  const out = [];
  for (let p = 0; p < MAX_PAGES; p++) {
    const url = `https://in.indeed.com/jobs?q=${encodeURIComponent(what)}&l=${encodeURIComponent(CITY)}&start=${p * 10}`;
    const r = await getPage(url);
    if (r.stop) return { out, stop: r.stop };
    const jobs = parseIndeed(r.html);
    if (jobs === null) return { out, stop: "page layout not recognised (Indeed may have changed it, or served a block page)" };
    if (!jobs.length) break;
    out.push(...jobs);
  }
  return { out };
}

// ── Naukri: listing pages embed job data as JSON-LD / initial state ────────
function parseNaukri(html) {
  const jobs = [];
  for (const m of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)) {
    let j; try { j = JSON.parse(m[1]); } catch { continue; }
    const items = j?.itemListElement || (Array.isArray(j) ? j : [j]);
    for (const it of items) {
      const p = it.item || it;
      if (p?.["@type"] !== "JobPosting") continue;
      jobs.push({
        company: txt(p.hiringOrganization?.name), title: txt(p.title),
        location: txt([].concat(p.jobLocation || []).map((l) => l.address?.addressLocality).filter(Boolean).join(", ")),
        salary: txt(p.baseSalary?.value ? `${p.baseSalary.value.minValue || ""}-${p.baseSalary.value.maxValue || ""} ${p.baseSalary.value.unitText || ""}` : ""),
        posted: txt(p.datePosted), url: p.url || it.url || "", snippet: txt(p.description).slice(0, 200),
      });
    }
  }
  return jobs.length ? jobs : null;
}
async function naukri(what) {
  const out = [];
  for (let p = 1; p <= MAX_PAGES; p++) {
    const url = `https://www.naukri.com/${slug(what)}-jobs-in-${slug(CITY)}${p > 1 ? "-" + p : ""}`;
    const r = await getPage(url);
    if (r.stop) return { out, stop: r.stop };
    const jobs = parseNaukri(r.html);
    if (jobs === null) return { out, stop: "no job data in the page HTML (Naukri loads jobs by script; this page can't be read without a browser)" };
    out.push(...jobs);
  }
  return { out };
}

// ── run ───────────────────────────────────────────────────────────────────
const SOURCES = { indeed, naukri };
const rows = new Map(); const log = [];
for (const [name, fn] of Object.entries(SOURCES)) {
  let stopped = null;
  for (const what of SEARCHES) {
    if (stopped) break;
    const { out, stop } = await fn(what);
    for (const j of out) {
      if (!j.company || !j.title) continue;
      const key = `${j.company.toLowerCase()}|${j.title.toLowerCase()}|${area(j.location).toLowerCase()}`;
      if (rows.has(key)) continue;
      rows.set(key, { source: name, category: category(j.title, j.snippet), area: area(j.location), ...j });
    }
    log.push(`${name} "${what}": ${out.length} ads${stop ? " — STOPPED: " + stop : ""}`);
    console.log(log.at(-1));
  }
}
const cols = ["category", "company", "title", "area", "location", "salary", "posted", "source", "url"];
const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const sorted = [...rows.values()].sort((a, b) => a.category.localeCompare(b.category) || a.company.localeCompare(b.company));
fs.writeFileSync("job-leads.csv", "﻿" + [cols.join(","), ...sorted.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n"));
const byCompany = new Map();
for (const r of sorted) byCompany.set(r.company, (byCompany.get(r.company) || 0) + 1);
console.log(`\nSaved ${sorted.length} ads from ${byCompany.size} companies to job-leads.csv`);
console.log("Top hiring companies:", [...byCompany].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([c, n]) => `${c} (${n})`).join(", "));
