// deploy/reset-owner.cjs - give the owner account a fresh password (or create it).
//   node deploy/reset-owner.cjs email@example.com "Full Name"
// Prints the new password ONCE. Nothing is stored in plain text.
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const prisma = new PrismaClient();
const email = String(process.argv[2] || "").trim().toLowerCase();
const name = String(process.argv[3] || "Owner").trim();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { console.error("Give an email."); process.exit(1); }
const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
const pw = Array.from(crypto.randomBytes(12)).map((b) => abc[b % abc.length]).join("");
(async () => {
  const hash = await bcrypt.hash(pw, 10);
  const u = await prisma.user.findUnique({ where: { email } });
  if (u) await prisma.user.update({ where: { email }, data: { passwordHash: hash, active: true, role: "owner" } });
  else await prisma.user.create({ data: { name, email, role: "owner", passwordHash: hash, active: true } });
  console.log("\n==============================================");
  console.log(" UngalPro HR login  : https://hr.ungalpro.com");
  console.log(" Email              : " + email);
  console.log(" New password       : " + pw);
  console.log(" (" + (u ? "password reset" : "owner account created") + ". Change it after login.)");
  console.log("==============================================\n");
})().catch((e) => { console.error(e.message); process.exit(1); }).finally(() => prisma.$disconnect());
