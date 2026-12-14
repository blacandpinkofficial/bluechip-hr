// lib/prisma.js — one app, one DATABASE PER AGENCY (13 Dec 2026).
//
// UngalPro HR is sold to many agencies. Each agency's candidates, clients,
// payroll and invoices live in its OWN Postgres database, so one agency can
// never read another's rows even if a query somewhere forgets a filter —
// there is no filter to forget. The 280-odd `prisma.x.y()` calls in the app
// are unchanged: `prisma` below is a thin proxy that hands each call to the
// client of the agency the current request belongs to.
//
// Which agency is "current", in order:
//   1. runAs(slug, fn) / enterAgency(slug) — explicit (login, nightly job).
//   2. the bc_agency cookie set at login. Tampering with it is harmless: the
//      session token only exists in the database it was created in, so a
//      wrong cookie simply means "not signed in".
//   2b. public careers pages: /careers/a/<slug>/… (middleware sets a header
//      and the bc_pub cookie so the apply forms keep the same agency).
//   3. otherwise the first agency ("main" = the database in DATABASE_URL).
//
// Database name of an agency = <main database>_<slug>; it is derived, never
// read from the request. deploy/new-agency.sh creates it.

import { PrismaClient } from "@prisma/client";
import { AsyncLocalStorage } from "node:async_hooks";
import { cookies, headers } from "next/headers";

export const AGENCY_COOKIE = "bc_agency";
export const PUBLIC_AGENCY_COOKIE = "bc_pub";   // a visitor who opened /careers/a/<slug> (set by middleware.js)
export const AGENCY_HEADER = "x-hr-agency";      // set by middleware.js on /careers/a/<slug>/… requests
export const MAIN = "main";
const SLUG = /^[a-z][a-z0-9]{1,29}$/;
const MAX_CLIENTS = 100;

const g = globalThis;
const clients = (g.__hrClients ||= new Map());
const als = (g.__hrAgencyAls ||= new AsyncLocalStorage());
const reg = (g.__hrAgencyReg ||= { at: 0, list: null, loading: null });

export const validSlug = (s) => s === MAIN || SLUG.test(String(s || ""));

function urlFor(slug) {
  if (slug === MAIN) return process.env.DATABASE_URL;
  const u = new URL(process.env.DATABASE_URL);
  u.pathname = `${u.pathname}_${slug}`;
  if (!u.searchParams.has("connection_limit")) u.searchParams.set("connection_limit", "3"); // one small pool per agency
  return u.toString();
}

function clientFor(slug) {
  let c = clients.get(slug);
  if (c) return c;
  if (clients.size >= MAX_CLIENTS) throw new Error("Too many agency databases open.");
  const log = process.env.NODE_ENV === "production" ? ["error"] : ["error", "warn"];
  c = slug === MAIN ? new PrismaClient({ log }) : new PrismaClient({ log, datasources: { db: { url: urlFor(slug) } } });
  clients.set(slug, c);
  return c;
}

/** The agency this request (or job) is working in. Never throws. */
export function currentAgency() {
  let slug = als.getStore();
  // outside a request there are no headers or cookies. Staff cookie beats the public-visitor cookie.
  if (!slug) { try { slug = headers().get(AGENCY_HEADER) || cookies().get(AGENCY_COOKIE)?.value || cookies().get(PUBLIC_AGENCY_COOKIE)?.value; } catch { slug = null; } }
  if (!slug || slug === MAIN || !SLUG.test(slug)) return MAIN;
  if (reg.list && !reg.list.some((a) => a.slug === slug)) return MAIN; // unknown or switched-off agency
  return slug;
}

/** Load the list of agencies from the first database (refreshed every minute). Call before trusting the cookie. */
export async function ensureAgencies(force = false) {
  if (!force && reg.list && Date.now() - reg.at < 60000) return reg.list;
  reg.loading ||= clientFor(MAIN).agency.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } })
    .then((rows) => rows.filter((a) => SLUG.test(a.slug)))
    .catch((e) => { console.error("[agencies] list failed:", e?.message); return reg.list || []; })
    .then((rows) => { reg.list = rows; reg.at = Date.now(); reg.loading = null; return rows; });
  return reg.loading;
}

/** Every agency slug, the first one included. Uses the last loaded list. */
export const agencySlugs = () => [MAIN, ...(reg.list || []).map((a) => a.slug)];

/** Run fn with every prisma call inside it going to that agency's database. */
export function runAs(slug, fn) {
  if (!validSlug(slug)) throw new Error("Bad agency");
  return als.run(slug, fn);
}
/** Switch the REST of this request to an agency (used by login once the email is matched). */
export function enterAgency(slug) {
  if (!validSlug(slug)) throw new Error("Bad agency");
  als.enterWith(slug);
}

export const prisma = new Proxy({}, {
  get(_target, prop) {
    const c = clientFor(currentAgency());
    const v = c[prop];
    return typeof v === "function" ? v.bind(c) : v;
  },
});

// Load the agency list as soon as the server starts (not during the build), so the very first request already
// knows which agencies exist and an unknown /careers/a/<slug> never opens a database connection (14 Dec 2026).
if (process.env.NEXT_PHASE !== "phase-production-build" && process.env.DATABASE_URL) ensureAgencies().catch(() => {});

export default prisma;
