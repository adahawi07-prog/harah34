// npm run create-admin -- 05XXXXXXXX "الاسم"
// ينشئ أول حساب إدارة في قاعدة بيانات الإنتاج (بدل البيانات التجريبية). يدخل بعدها برقمه ورمز التحقق.
import { PrismaClient } from "@prisma/client";
import { normalizeSaudiPhone, maskPhone } from "../src/lib/phone.ts";

const [rawPhone, ...nameParts] = process.argv.slice(2);
const phone = normalizeSaudiPhone(rawPhone ?? "");
const name = nameParts.join(" ").trim();
if (!phone || name.length < 3) {
  console.error('الاستخدام: npm run create-admin -- 05XXXXXXXX "الاسم"');
  process.exit(1);
}

const db = new PrismaClient();
const user = await db.user.upsert({ where: { phone }, update: { role: "ADMIN", name }, create: { phone, name, role: "ADMIN" } });
console.log(`تم: ${user.name} (${maskPhone(phone)}) صار من الإدارة. ادخل بالموقع برقمك.`);
await db.$disconnect();
