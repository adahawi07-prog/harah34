# حارة 34

منصة لاكتشاف مواهب كرة القدم في فرق الحواري بالمملكة العربية السعودية، ضمن الطريق إلى كأس العالم 2034.

## التشغيل
```bash
npm install
cp .env.example .env          # عبّئ DATABASE_URL
npx prisma migrate dev --name init
npm run db:seed
npm run dev
```
افتح http://localhost:3000

## الصفحات
| الصفحة | الرابط |
| --- | --- |
| الرئيسية | `/` |
| تسجيل فريق | `/register` |
| الترتيب | `/standings?governorate=صبيا&ageGroup=U2009_2011` |
| مباريات المدرب | `/coach` |
| تقييم لاعبي مباراة | `/coach/matches/[id]` |
| بحث الكشّافين | `/scouts` |

## الـAPI
| المسار | الوظيفة |
| --- | --- |
| `POST /api/teams` | تسجيل فريق ولاعبيه |
| `POST /api/evaluations` | حفظ تقييمات المدرب |
| `POST /api/seasons/[id]/schedule` | توليد قرعة دوري الحارة (الإدارة) |

## مع Claude Code
افتح المجلد في Claude Code وابدأ بـ:
> اقرأ CLAUDE.md و docs/ROADMAP.md، ثبّت المشروع وشغّل الاختبارات، ثم نفّذ المرحلة 1.

صاحب الفكرة: عبدالله ضحوي
