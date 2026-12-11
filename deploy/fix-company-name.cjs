// One-off (6 Dec 2026): the Setting row created on the first start still had the old Blue Chip name. Safe to run again.
// 11 Dec 2026: also move the invoice prefix BCH -> UPHR, but only while no invoice has been raised (numbers must stay gapless).
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
(async () => {
  const r = await db.setting.updateMany({ where: { companyName: { startsWith: 'Blue Chip' } }, data: { companyName: 'UngalPro HR' } });
  console.log('company name rows fixed:', r.count);
  if ((await db.invoice.count()) === 0) {
    const p = await db.setting.updateMany({ where: { invoicePrefix: 'BCH' }, data: { invoicePrefix: 'UPHR' } });
    console.log('invoice prefix rows fixed:', p.count);
  } else console.log('invoices exist - prefix left as is (change it in Settings at the start of a financial year)');
})().catch((e) => console.log('skip:', e.message)).finally(() => db.$disconnect());
