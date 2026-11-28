import Link from "next/link";

export default function Forbidden() {
  return (
    <div className="card mx-auto max-w-md space-y-3 text-center">
      <h1 className="text-3xl font-black">لا تملك صلاحية لهذه الصفحة</h1>
      <p className="text-muted">إذا كنت مدربًا أو كشّافًا، قدّم طلب اعتماد لتراجعه الإدارة.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/apply" className="btn">طلب اعتماد</Link>
        <Link href="/" className="btn !bg-transparent !text-ink ring-1 ring-line">الصفحة الرئيسية</Link>
      </div>
    </div>
  );
}
