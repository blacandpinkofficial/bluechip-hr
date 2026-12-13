// /agencies — the first agency's owner sees every agency on UngalPro HR and can switch one off (13 Dec 2026).
// Switching off stops its logins and hides its jobs; its database and files are kept.
import { redirect } from "next/navigation";
import { prisma, MAIN, currentAgency } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function Agencies() {
  const s = await getSession();
  if (!s) redirect("/login?next=/agencies");
  if (s.user.role !== "owner" || currentAgency() !== MAIN) redirect("/dashboard");
  const rows = await prisma.agency.findMany({ orderBy: { createdAt: "asc" } }).catch(() => []);
  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: 20 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700 }}>Agencies on UngalPro HR</h1>
      <p style={{ color: "#555", margin: "6px 0 16px" }}>Each agency has its own separate database. Add one with NEW-AGENCY.bat. Switching one off stops its logins and hides its jobs; nothing is deleted.</p>
      {rows.length === 0 && <p>No other agencies yet.</p>}
      {rows.map((a) => (
        <form key={a.slug} method="post" action="/api/agencies" style={{ display: "flex", gap: 12, alignItems: "center", border: "1px solid #ddd", borderRadius: 10, padding: 12, marginBottom: 8 }}>
          <input type="hidden" name="slug" value={a.slug} />
          <div style={{ flex: 1 }}><b>{a.name}</b><div style={{ color: "#666", fontSize: 13 }}>{a.slug} · since {new Date(a.createdAt).toLocaleDateString("en-IN")} · page: /careers/a/{a.slug}</div></div>
          <span style={{ fontSize: 13, color: a.active ? "#0a7" : "#b00" }}>{a.active ? "On" : "Off"}</span>
          <button name="action" value={a.active ? "off" : "on"} style={{ border: "1px solid #999", borderRadius: 8, padding: "6px 12px" }}>{a.active ? "Switch off" : "Switch on"}</button>
        </form>
      ))}
    </main>
  );
}
