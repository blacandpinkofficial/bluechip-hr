"use client";
// Recruiter calls — owner only. The report itself lives in
// components/RecruiterCallsReport.jsx so the Today tab can show the same thing.
import Shell from "@/components/Shell";
import RecruiterCallsReport from "@/components/RecruiterCallsReport";

export default function RecruiterCallsPage() {
  return (
    <Shell title="Recruiter calls" subtitle="Every recruiter's calls, interviews and placements — any day, the last week, or any month.">
      <RecruiterCallsReport />
    </Shell>
  );
}
