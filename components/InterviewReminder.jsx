"use client";
import { interviewReminder } from "@/lib/interviewReminder.mjs";

export default function InterviewReminder({ interview, dismiss }) {
  const draft = interviewReminder(interview);
  if (!draft) return null;
  const action = draft.error ? <span className="text-xs text-slate-600">{draft.error}</span> :
    <a className="btn-ghost text-sm" target="_blank" rel="noopener noreferrer"
      title="Review the message in WhatsApp Web before sending"
      onClick={e => {
        if (!interviewReminder(interview)?.url) {
          e.preventDefault();
          window.alert("This interview time has passed. Check the latest schedule.");
        }
      }} href={draft.url}>Send reminder</a>;
  if (!dismiss) return <div className="mt-2">{action}</div>;
  return <div className="card flex flex-wrap items-center gap-3 p-3 my-3 text-sm" role="status">
    <div className="flex-1"><strong>{interview.candidate?.name}</strong>
      <div>{[interview.requirement?.clientName, draft.slot].filter(Boolean).join(" · ")}</div>
      {!draft.error && <div className="text-xs text-slate-600">Optional. Review and send in WhatsApp Web.</div>}
    </div>
    {action}
    <button type="button" className="text-sm underline" onClick={dismiss}>Dismiss</button>
  </div>;
}
