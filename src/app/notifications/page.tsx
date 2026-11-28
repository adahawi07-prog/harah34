import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

const fmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { timeZone: "Asia/Riyadh", dateStyle: "medium", timeStyle: "short" });

export default async function NotificationsPage() {
  const user = await requirePageRole("/notifications");
  const items = await db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 50 });
  // فتح الصفحة يعني قراءة الإشعارات
  await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });

  return (
    <div className="space-y-6">
      <h1 className="text-4xl font-black">الإشعارات</h1>
      {items.length === 0 && <p className="card text-muted">لا توجد إشعارات.</p>}
      <ul className="space-y-2">
        {items.map((n) => {
          const inner = (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-bold">{!n.readAt && <span className="ml-1 inline-block size-2 rounded-full bg-pitch align-middle" aria-label="جديد" />}{n.title}</p>
                <p className="text-xs text-muted">{fmt.format(n.createdAt)}</p>
              </div>
              <p className="text-sm text-muted">{n.body}</p>
            </>
          );
          return (
            <li key={n.id}>
              {n.link ? <Link href={n.link} className={`card block hover:border-pitch ${!n.readAt ? "!border-pitch" : ""}`}>{inner}</Link> : <div className="card">{inner}</div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
