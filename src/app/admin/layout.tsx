import Link from "next/link";
import { requirePageRole } from "@/lib/auth";

const tabs = [
  { href: "/admin", label: "نظرة عامة" },
  { href: "/admin/teams", label: "الفرق" },
  { href: "/admin/people", label: "المدربون والكشّافون" },
  { href: "/admin/seasons", label: "المواسم والمباريات" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requirePageRole("/admin", "ADMIN");
  return (
    <div className="space-y-6">
      <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} className="shrink-0 rounded-full border border-line bg-card px-4 py-2 text-sm font-bold hover:border-pitch">
            {t.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
