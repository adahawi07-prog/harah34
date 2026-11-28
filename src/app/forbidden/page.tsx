import Link from "next/link";

export default function Forbidden() {
  return (
    <div className="card mx-auto max-w-md space-y-3 text-center">
      <h1 className="text-3xl font-black">لا تملك صلاحية لهذه الصفحة</h1>
      <p className="text-muted">إذا كنت مدربًا أو كشّافًا، تواصل مع إدارة حارة 34 لاعتماد حسابك.</p>
      <Link href="/" className="btn">الصفحة الرئيسية</Link>
    </div>
  );
}
