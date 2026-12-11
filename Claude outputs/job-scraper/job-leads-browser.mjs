// job-leads-browser.mjs — the same job-ad collector, run in your real Chrome.
// A visible Chrome window opens (its own profile in .\chrome-profile, kept
// between runs so cookies build up). It goes through Indeed India and Naukri
// at a normal pace. If a site shows a check ("verify you are human" /
// CAPTCHA), it beeps and waits: solve it in the window, then press Enter here.
// Output: job-leads.csv (sorted by category), opens in Excel.
//
// Options (env): DELAY=seconds per page (default 6), PAGES=pages per search (default 3).
// Run once a day at most. Your own risk: both sites' terms forbid automated collection.

import fs from "fs";
import readline from "readline";
import { chromium } from "playwright";

const SEARCHES = ["telecaller", "customer support", "bpo voice", "non voice", "data entry", "sales executive", "accountant", "ar caller"];
const CITY = process.argv[2] || "Chennai";
const DELAY_MS = Math.max(0, Number(process.env.DELAY ?? 6)) * 1000;
const PAGES = Number(process.env.PAGES) || 3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slug = (s) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-");
const clean = (s) => String(s || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

const CATS = [
  ["Healthcare RCM", /\b(ar caller|rcm|medical (billing|coding)|denial|cpc|eligibility)\b/i],
  ["BPO Voice", /\b(voice|telecall|tele ?caller|call cent|inbound|outbound|customer (care|support|service)|cce|chat process)\b/i],
  ["Non-voice / Back office", /\b(non[- ]?voice|back ?office|backend|process associate|data (entry|processing)|mis|kyc)\b/i],
  ["Sales", /\b(sales|business development|bde|field|marketing executive|relationship (manager|executive))\b/i],
  ["Accounts", /\b(account|tally|gst|finance|audit|billing executive)\b/i],
  ["HR / Admin", /\b(hr|recruit|admin|front office|receptionist)\b/i],
];
const category = (t) => (CATS.find(([, re]) => re.test(t)) || ["Other"])[0];
const AREAS = ["OMR", "Guindy", "Ambattur", "Porur", "Velachery", "Tambaram", "Perungudi", "Sholinganallur", "Siruseri", "Thoraipakkam", "T Nagar", "Nungambakkam", "Anna Nagar", "Vadapalani", "Egmore", "Adyar", "Chromepet", "Sriperumbudur", "Taramani", "Kodambakkam", "Mylapore", "Teynampet", "Ekkaduthangal", "Navalur", "Pallavaram"];
const area = (l) => AREAS.find((a) => String(l).toLowerCase().includes(a.toLowerCase())) || (String(l || "").split(/[,(]/)[0].trim() || CITY);

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((r) => rl.question(q, r));
const CHECK_RE = /captcha|verify you are human|are you a robot|just a moment|unusual traffic|security check|access denied/i;

async function open(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(2500);
  for (let tries = 0; tries < 3; tries++) {
    const t = `${await page.title().catch(() => "")} ${(await page.locator("body").innerText().catch(() => "")).slice(0, 3000)}`;
    if (!CHECK_RE.test(t)) return true;
    process.stdout.write("\x07");
    await ask(`\n>>> ${new URL(url).host} is showing a check. Solve it in the Chrome window, then press Enter here (or type skip): `)
      .then((a) => { if (/skip/i.test(a)) tries = 99; });
    await page.waitForTimeout(2000);
  }
  return false;
}

async function indeed(page, what) {
  const out = [];
  for (let p = 0; p < PAGES; p++) {
    if (!(await open(page, `https://in.indeed.com/jobs?q=${encodeURIComponent(what)}&l=${encodeURIComponent(CITY)}&start=${p * 10}`))) break;
    const jobs = await page.evaluate(() => {
      const r = window.mosaic?.providerData?.["mosaic-provider-jobcards"]?.metaData?.mosaicProviderJobCardsModel?.results;
      if (r) return r.map((j) => ({ company: j.company, title: j.title || j.displayTitle, location: j.formattedLocation,
        salary: j.salarySnippet?.text || "", posted: j.formattedRelativeTime, url: j.jobkey ? `https://in.indeed.com/viewjob?jk=${j.jobkey}` : "" }));
      return [...document.querySelectorAll("div.job_seen_beacon, li div.cardOutline")].map((c) => ({
        company: c.querySelector('[data-testid="company-name"]')?.innerText, title: c.querySelector("h2 a span, h2 span")?.innerText,
        location: c.querySelector('[data-testid="text-location"]')?.innerText, salary: c.querySelector('[class*="salary"]')?.innerText || "",
        posted: c.querySelector('[data-testid="myJobsStateDate"]')?.innerText || "", url: c.querySelector("h2 a")?.href || "" }));
    }).catch(() => []);
    if (!jobs.length) break;
    out.push(...jobs);
    await sleep(DELAY_MS);
  }
  return out;
}

async function naukri(page, what) {
  const out = [];
  for (let p = 1; p <= PAGES; p++) {
    if (!(await open(page, `https://www.naukri.com/${slug(what)}-jobs-in-${slug(CITY)}${p > 1 ? "-" + p : ""}`))) break;
    await page.waitForSelector(".srp-jobtuple-wrapper, article.jobTuple", { timeout: 15000 }).catch(() => {});
    const jobs = await page.evaluate(() =>
      [...document.querySelectorAll(".srp-jobtuple-wrapper, article.jobTuple")].map((c) => ({
        title: c.querySelector("a.title")?.innerText, company: c.querySelector("a.comp-name, .comp-name, a.subTitle")?.innerText,
        location: c.querySelector(".locWdth, .loc-wrap, .location")?.innerText, salary: c.querySelector(".sal-wrap, .sal, .salary")?.innerText || "",
        posted: c.querySelector(".job-post-day, .fleft.postedDate")?.innerText || "", url: c.querySelector("a.title")?.href || "" }))
    ).catch(() => []);
    if (!jobs.length) break;
    out.push(...jobs);
    await sleep(DELAY_MS);
  }
  return out;
}

const ctx = await chromium.launchPersistentContext("./chrome-profile", { channel: "chrome", headless: false, viewport: null });
const page = ctx.pages()[0] || (await ctx.newPage());
const rows = new Map();
for (const [name, fn] of [["indeed", indeed], ["naukri", naukri]]) {
  for (const what of SEARCHES) {
    const jobs = await fn(page, what);
    let added = 0;
    for (const j0 of jobs) {
      const j = Object.fromEntries(Object.entries(j0).map(([k, v]) => [k, clean(v)]));
      if (!j.company || !j.title) continue;
      const key = `${j.company}|${j.title}|${area(j.location)}`.toLowerCase();
      if (rows.has(key)) continue;
      rows.set(key, { category: category(j.title), area: area(j.location), source: name, ...j });
      added++;
    }
    console.log(`${name} "${what}": ${jobs.length} ads, ${added} new`);
  }
}
await ctx.close();
rl.close();
const cols = ["category", "company", "title", "area", "location", "salary", "posted", "source", "url"];
const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const sorted = [...rows.values()].sort((a, b) => a.category.localeCompare(b.category) || a.company.localeCompare(b.company));
fs.writeFileSync("job-leads.csv", "﻿" + [cols.join(","), ...sorted.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n"));
const by = new Map(); for (const r of sorted) by.set(r.company, (by.get(r.company) || 0) + 1);
console.log(`\nSaved ${sorted.length} ads from ${by.size} companies to job-leads.csv`);
console.log("Top hiring:", [...by].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([c, n]) => `${c} (${n})`).join(", "));
