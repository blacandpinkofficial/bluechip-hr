import { getSettings } from "@/lib/settings";
import ApplyForm from "../ApplyForm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata = { title: "Register with UngalPro HR", robots: { index: false } };

// Reached from "More jobs near you" (outside ads). Not an application to that
// employer: the candidate joins our pool for that kind of role, and a
// recruiter calls with matching openings we are actually hiring for.
export default async function Register({ searchParams }) {
  const settings = await getSettings().catch(() => null);
  const role = String(searchParams?.role || "").slice(0, 120);
  if (!settings?.careersEnabled) return <main className="mx-auto max-w-xl p-6">Registrations are closed right now.</main>;
  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <h1 className="text-2xl font-semibold text-chip-900">Register with UngalPro HR</h1>
      <p className="mt-2 text-sm text-slate-600">
        {role ? <>Looking for <b>{role}</b> jobs? </> : null}
        Leave your details once. A recruiter will call you when we have a matching opening — free for candidates, always.
      </p>
      <p className="mt-1 text-xs text-slate-500">This does not apply you to the ad you saw on another site.</p>
      <ApplyForm designation={role || "a suitable role"} prefillRole={role} />
    </main>
  );
}
