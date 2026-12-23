"use client";
import { useEffect, useState } from "react";
import InterviewReminder from "./InterviewReminder";

const clock = new Intl.DateTimeFormat("en-IN", {
  timeZone:"Asia/Kolkata", hour:"numeric", minute:"2-digit", hour12:true
});
const memory = new Map();
function read(key) {
  try { return localStorage.getItem(key); } catch { return memory.get(key); }
}
function save(key, value) {
  try { localStorage.setItem(key, value); } catch { memory.set(key, value); }
}
function stamp(i) { return i.id + "." + i.scheduledAt; }
function title(i) {
  return i.minutes === 60 ? "Interview in 1 hour" : "Interview in " + i.minutes + (i.minutes === 1 ? " minute" : " minutes");
}

export default function InterviewAlerts({account, write}) {
  const [rows, setRows] = useState([]);
  const [permission, setPermission] = useState("");
  const prefix = "hr.alert." + account + ".";

  useEffect(() => {
    let timer, controller, stopped = false;
    if ("Notification" in window) setPermission(Notification.permission);
    async function check() {
      clearTimeout(timer);
      controller?.abort();
      const request = controller = new AbortController();
      let delay = 60000;
      try {
        const res = await fetch("/api/interview-alerts",{cache:"no-store",signal:request.signal});
        if (!res.ok) { setRows([]); return; }
        const data = await res.json();
        if (stopped || request.signal.aborted) return;
        if (data.account !== account) { setRows([]); return; }
        delay = Math.max(500, data.delay);
        const pending = data.alerts.filter(i => !read(prefix + stamp(i)));
        setRows(pending);
        const first = pending[0];
        if (first && document.hidden && window.Notification?.permission === "granted") {
          const key = prefix + stamp(first) + ".desktop";
          if (!read(key)) {
            try {
              const popup = new Notification(title(first), {
                tag:key, body:"Open UngalPro HR to review the interview."
              });
              popup.onclick = () => { window.focus(); popup.close(); };
              save(key, first.scheduledAt);
            } catch { /* In-page alerts remain available. */ }
          }
        }
      } catch {
        if (!request.signal.aborted) { setRows([]); delay = 15000; }
      } finally {
        if (!stopped && !request.signal.aborted) timer = setTimeout(check, delay);
      }
    }
    function sync(e) {
      if (e.key?.startsWith(prefix) && !e.key.endsWith(".desktop")) check();
    }
    try {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(prefix) && Date.parse(read(key)) < Date.now()) localStorage.removeItem(key);
      }
    } catch { /* Storage is optional. */ }
    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    window.addEventListener("storage", sync);
    window.addEventListener("interviews-changed", check);
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
      window.removeEventListener("storage", sync);
      window.removeEventListener("interviews-changed", check);
    };
  }, [account, prefix]);

  const i = rows[0];
  if (!i) return null;
  return <aside aria-label="Interview alert" className="fixed bottom-4 right-4 z-50 bg-white rounded-xl border border-slate-300 shadow-xl p-5 text-sm"
    style={{width:"min(380px, calc(100vw - 32px))",maxHeight:"85vh",overflowY:"auto"}}>
    <div className="flex justify-between items-center gap-2">
      <h2 role="alert" className="text-lg">{title(i)}</h2>
      <button className="underline" type="button" onClick={()=>{
        save(prefix + stamp(i), i.scheduledAt);
        setRows(r=>r.slice(1));
      }}>{rows.length > 1 ? "Next (" + (rows.length-1) + ")" : "Dismiss"}</button>
    </div>
    <p className="font-semibold mt-3">{i.candidate.name}</p>
    <p>{[i.requirement.designation, i.requirement.clientName].filter(Boolean).join(" · ")}</p>
    <p className="text-slate-600 mt-1">{clock.format(new Date(i.scheduledAt)).toUpperCase()} IST · {({direct:"In person",video:"Video",telephonic:"Phone"})[i.mode] || i.mode}</p>
    {write && <InterviewReminder interview={i}/>}
    {permission === "default" && <button type="button" className="mt-3 underline text-xs" onClick={async()=>{
      try { setPermission(await Notification.requestPermission()); } catch { setPermission(""); }
    }}>Enable desktop alerts for future interviews</button>}
  </aside>;
}
