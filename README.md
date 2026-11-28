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
افتح http://localhost:3000 وادخل بأحد الأرقام التجريبية (الإدارة 0500000000، مدرب 0500000001، كشّاف 0500000002). رمز التحقق يظهر في الطرفية.

## الصفحات
| الصفحة | الرابط |
| --- | --- |
| الرئيسية | `/` |
| تسجيل الدخول | `/login` |
| موافقة ولي الأمر | `/consent/[token]` |
| تسجيل فريق | `/register` |
| الترتيب | `/standings?governorate=صبيا&ageGroup=U2009_2011` |
| مباريات المدرب | `/coach` |
| تقييم لاعبي مباراة | `/coach/matches/[id]` |
| بحث الكشّافين | `/scouts` |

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

## مع Claude Code
افتح المجلد في Claude Code وابدأ بـ:
> اقرأ CLAUDE.md و docs/ROADMAP.md، ثبّت المشروع وشغّل الاختبارات، ثم نفّذ المرحلة 1.

صاحب الفكرة: عبدالله ضحوي
