const zone = { timeZone: "Asia/Kolkata" };
const dateFormat = new Intl.DateTimeFormat("en-IN", { ...zone, weekday:"long", day:"numeric", month:"long", year:"numeric" });
const timeFormat = new Intl.DateTimeFormat("en-IN", { ...zone, hour:"numeric", minute:"2-digit", hour12:true });

export function activeInterview(i, now = Date.now()) {
  const fields = i?.flow?.fields || {};
  const date = new Date(i?.scheduledAt);
  if (!i || !(date.getTime() > now) || i.attended || i.placement ||
      (i.outcome && i.outcome !== "pending") || fields.decision ||
      !["", "Rescheduled", "No Response"].includes(fields.scheduledStatus || "")) return false;
  return true;
}

export function interviewReminder(i, now = Date.now()) {
  if (!activeInterview(i, now)) return null;
  const fields = i.flow?.fields || {};
  const date = new Date(i.scheduledAt);

  const number = String(fields.mobile || i.candidate?.phone || "").replace(/[\s()-]/g, "");
  const phone = /^(?:0|(?:\+|00)?91)?([6-9]\d{9})$/.exec(number)?.[1];
  if (!phone) return { error:"Check the candidate’s mobile number to use WhatsApp." };
  const name = i.candidate?.name?.trim();
  const company = i.requirement?.clientName?.trim();
  const role = i.requirement?.designation?.trim();
  const mode = {direct:"in-person ", telephonic:"phone ", video:"video "}[i.mode] || "";
  const slot = dateFormat.format(date) + " at " + timeFormat.format(date).toUpperCase() + " IST";
  const message = [
    name ? "Hi " + name + "," : "Hello,",
    "Your " + mode + "interview" + (role ? " for the " + role + " role" : "") +
      (company ? " with " + company : "") + " is scheduled for " + slot + ".",
    "Please reply YES to confirm you can attend. If you need to reschedule, please let me know what time works for you.",
    "Thank you!"
  ].join("\n\n");
  return { slot, url:"https://web.whatsapp.com/send?phone=91" + phone + "&text=" + encodeURIComponent(message) };
}
