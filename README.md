# حارة 34

منصة لاكتشاف مواهب كرة القدم في فرق الحواري بالمملكة العربية السعودية، ضمن الطريق إلى كأس العالم 2034.

## التشغيل
```bash
npm install
cp .env.example .env          # عبّئ DATABASE_URL و AUTH_SECRET
npx prisma migrate dev --name init
npm run db:seed
npm run dev
```
افتح http://localhost:3000 وادخل بأحد الأرقام التجريبية (الإدارة 0500000000، مدرب 0500000001، كشّاف 0500000002، جهة رسمية 0500000004). رمز التحقق يظهر في الطرفية.

## الصفحات
| الصفحة | الرابط |
| --- | --- |
| الرئيسية | `/` |
| تسجيل الدخول | `/login` |
| موافقة ولي الأمر | `/consent/[token]` |
| تسجيل فريق | `/register` |
| الترتيب | `/standings?governorate=صبيا&ageGroup=U2009_2011` |
| مباريات المدرب | `/coach` |
| إدارة المباراة وتقييم لاعبيها | `/coach/matches/[id]` |
| بحث الكشّافين | `/scouts` |
| طلب اعتماد مدرب أو كشّاف | `/apply` |
| لوحة الإدارة | `/admin` |
| ملف اللاعب | `/players/[id]` |
| موافقات ولي الأمر وطلبات التواصل | `/guardian` |
| اشتراك الكشّافين | `/scouts/subscribe` |
| القوائم المختصرة | `/scouts/lists` |
| الإشعارات | `/notifications` |
| لوحة الأرقام (الإدارة والجهات الرسمية) | `/stats` |

## الـAPI
| المسار | الوظيفة |
| --- | --- |
| `POST /api/auth/request-otp` | إرسال رمز التحقق |
| `POST /api/auth/verify-otp` | التحقق وفتح الجلسة |
| `POST /api/auth/logout` | تسجيل الخروج |
| `POST /api/consent/[token]` | رد ولي الأمر |
| `POST /api/teams` | تسجيل فريق ولاعبيه |
| `POST /api/evaluations` | حفظ تقييمات المدرب |
| `POST /api/seasons/[id]/schedule` | توليد قرعة دوري الحارة (الإدارة) |
| `GET /api/admin/files?key=` | عرض رخصة مدرب (الإدارة) |
| `POST /api/media/upload-url` | حجز رفع صورة أو مقطع (مدرب المباراة) |
| `POST /api/media/[id]/complete` | التحقق من الملف المرفوع وتفعيله |
| `GET /api/media/[id]` | عرض صورة أو مقطع (حسب الصلاحية وموافقة النشر) |
| `DELETE /api/media/[id]` | حذف (الإدارة، أو من رفعه، أو ولي الأمر) |
| `POST /api/payments/webhook` | إشعار بوابة الدفع (Moyasar) |

إجراءات لوحة الإدارة وتسجيل أحداث المباراة تعمل عبر Server Actions في `src/app/admin/actions.ts` و `src/app/coach/matches/[id]/actions.ts`.

## النشر
الخطوات كاملة في [`docs/DEPLOY.md`](docs/DEPLOY.md): Supabase و Vercel ومزوّد الرسائل وأول حساب إدارة والتثبيت على الجوال.

## التخزين في الإنتاج
الملفات (رخص المدربين، صور ومقاطع اللاعبين) خاصة دائمًا. في الإنتاج استخدم حاوية S3 خاصة:
```
STORAGE_PROVIDER="s3"
S3_BUCKET="harah34-private"
S3_REGION="me-central-1"          # أو auto مع Cloudflare R2
S3_ENDPOINT=""                    # فارغ لـAWS، أو رابط R2 / Supabase S3
S3_ACCESS_KEY_ID="..."
S3_SECRET_ACCESS_KEY="..."
```
واضبط CORS للحاوية: السماح بـ`PUT` و`GET` من نطاق الموقع، مع الترويسة `content-type`، لأن المتصفح يرفع الملف مباشرة إلى الحاوية.

## الدفع في الإنتاج (Moyasar)
```
PAYMENT_PROVIDER="moyasar"
MOYASAR_SECRET_KEY="sk_live_..."      # جرّب أولًا بـ sk_test_
MOYASAR_WEBHOOK_SECRET="..."          # نفس الرمز في إعدادات webhook بلوحة Moyasar
SCOUT_PRICE_MONTHLY="499"             # بالريال
SCOUT_PRICE_YEARLY="4990"
```
رابط الـwebhook: `https://<نطاقك>/api/payments/webhook`. راجع أسماء حقول الفاتورة في توثيق Moyasar قبل التشغيل الفعلي.

## التثبيت على الجوال
الموقع تطبيق ويب قابل للتثبيت (PWA): من Safari «إضافة إلى الشاشة الرئيسية»، ومن Chrome «تثبيت التطبيق». يعمل بشاشة كاملة وأيقونة خاصة، ويعرض صفحة «لا يوجد اتصال» عند انقطاع الشبكة.

## مع Claude Code
افتح المجلد في Claude Code وابدأ بـ:
> اقرأ CLAUDE.md و docs/ROADMAP.md، ثبّت المشروع وشغّل الاختبارات، ثم نفّذ المرحلة 1.

صاحب الفكرة: عبدالله ضحوي
