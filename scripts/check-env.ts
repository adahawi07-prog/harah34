// npm run check-env — يفحص المتغيرات كما ستكون في الإنتاج
import { checkProductionEnv } from "../src/lib/env-check.ts";

const { errors, warnings } = checkProductionEnv(process.env);
for (const w of warnings) console.log(`تنبيه: ${w}`);
for (const e of errors) console.log(`خطأ:   ${e}`);
if (!errors.length) console.log(warnings.length ? "\nالإعدادات الأساسية سليمة، وراجع التنبيهات." : "\nالإعدادات سليمة.");
process.exit(errors.length ? 1 : 0);
