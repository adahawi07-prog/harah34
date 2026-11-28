import Link from "next/link";

const tabs = [
  { href: "/scouts", label: "البحث" },
  { href: "/scouts/lists", label: "قوائمي" },
  { href: "/scouts/subscribe", label: "الاشتراك" },
];

export default function ScoutTabs() {
  return (
    <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} className="shrink-0 rounded-full border border-line bg-card px-4 py-2 text-sm font-bold hover:border-pitch">
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
