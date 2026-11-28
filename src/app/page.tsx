import Link from "next/link";

const steps = [
  ["التسجيل", "الفريق يسجّل بأسماء لاعبيه وموافقة أولياء الأمور"],
  ["دوري الحارة", "مباريات بإشراف مدرب معتمد"],
  ["المحافظة", "أبطال الأحياء يتنافسون"],
  ["المنطقة", "تصفيات على مستوى المنطقة"],
  ["النهائيات", "بطولة وطنية يحضرها الكشّافون"],
  ["المعسكر", "تدريب ودراسة في الأكاديمية"],
  ["الاحتراف", "اللعب في دوري المواهب عبر نادٍ شريك"],
];

export default function Home() {
  return (
    <div className="space-y-12">
      <section className="rounded-3xl bg-ink px-6 py-12 text-paper md:px-12">
        <p className="font-display font-bold text-gold">الطريق إلى كأس العالم 2034</p>
        <h1 className="mt-2 text-5xl font-black md:text-7xl">حارة 34</h1>
        <p className="mt-4 max-w-2xl text-lg text-muted-dark">
          نكتشف موهبة كل حارة، ونطوّرها لين تلبس شعار المنتخب. تصفيات بين فرق الحواري بإشراف مدربين
          سعوديين معتمدين من الاتحاد السعودي لكرة القدم.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/register" className="btn">سجّل فريقك</Link>
          <Link href="/standings" className="btn !bg-transparent ring-1 ring-muted-dark">شوف الترتيب</Link>
        </div>
      </section>

      <section>
        <h2 className="text-3xl font-black">رحلة اللاعب</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-4">
          {steps.map(([title, text], i) => (
            <li key={title} className="card border-t-4 !border-t-pitch">
              <p className="font-display text-2xl font-black text-pitch-text">{i + 1}</p>
              <h3 className="mt-1 text-lg font-bold">{title}</h3>
              <p className="mt-1 text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
