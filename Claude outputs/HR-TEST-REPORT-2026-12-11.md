# UngalPro HR — test run 11 Dec 2026 (fake data, test copy, live site untouched)

## What worked
- Build clean; every page loads; logged-out access blocked (401)
- Candidate import: 40 rows → 37 usable, catches Excel-mangled/short/landline phones, no-name, in-file duplicate, "3.6" experience
- Re-import updates instead of duplicating (37 already on books, 0 new)
- Job sheet import: 6 clients, 7 openings; flags bad fee and "ten" positions
- Full flow: call → submit to client (double-send blocked) → interview → placement → GST invoice (CGST+SGST) → part payment → print
- Careers page + public apply; daily report, reports, payroll, reminders, Excel export

## Errors / fixes needed
1. Invoice numbers still start "BCH/" (Blue Chip) — default invoicePrefix in schema + Settings text. Change to e.g. "UPHR" in Settings, and change the default.
2. Job-sheet sample header still says "BLUE CHIP HR SOLUTIONS" (lib/importSheet.js:413).
3. Candidate import accepts an invalid email ("not-an-email") with no warning.
4. Fresher with salary "0" flagged "could not read salary"; employer "Fresher" shown as "Currently at Fresher".
5. Job import: a row with no company name is silently dropped (not shown as an error); CTC "abc" and HR phone "12345" not flagged.
6. Interview mode "walkin" (not in list) silently saved as "telephonic" instead of an error.
7. Minor: a phone typed as a plain number (919999000000) passes, so a number Excel already rounded to trailing zeros is not caught.

## Setup gaps (not bugs) before first real invoice
- Settings: company GSTIN, state code, address, bank. Each client needs GSTIN/state/address.
- Each opening needs "publish online" ticked to show on jobs.ungalpro.com.

## Round 2 — every role (owner, manager, team lead, 2 recruiters, public candidate) — ALL FIXED in code, not yet deployed
New features/bugs found and fixed:
- Team lead can now hand a candidate to a recruiter: "Assigned to" dropdown on each candidate (TL/manager/owner only), and TL can create a candidate straight onto a recruiter's list.
- Huge payment typo (₹99,99,99,999) crashed the invoice screen (500) → now "more than is still owed" message; overpaying an invoice also blocked.
- Public apply form accepted a bad email → now asks to check it. Manual candidate add/edit also checks email.
- Team lead setting a fee got "Nothing to update" → now "Only the owner can set the commercials".
- Invoice prefix BCH → UPHR (deploy auto-renames it while no invoices exist).
- Earlier list (1-7) all fixed.
Checked OK: permissions per role, deactivated login blocked, logout, password change, chat (team + direct), attendance in/out + TL corrections, training, reports, payroll (salary + per-joining incentive, recruiter sees only own), leads → opening, documents (exe blocked), careers page, duplicate applicant merged, rate limit on public form, export, all pages for owner/TL/recruiter.
Not a bug, decide later: an opening cannot be assigned to a specific recruiter (no such field); "1 month salary" fee type isn't supported (only % or flat ₹).
