// One-off (6 Dec 2026): the Setting row created on the first start still had the old Blue Chip name. Safe to run again.
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
db.setting.updateMany({ where: { companyName: { startsWith: 'Blue Chip' } }, data: { companyName: 'UngalPro HR' } })
  .then((r) => console.log('company name rows fixed:', r.count))
  .catch((e) => console.log('skip:', e.message))
  .finally(() => db.$disconnect());
