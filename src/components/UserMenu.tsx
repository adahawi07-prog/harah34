import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { unreadCount } from "@/lib/notify";

import { ROLE_LABELS } from "@/lib/roles";

export default async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) {
    return <Link href="/login" className="rounded-full bg-pitch-text px-4 py-1.5 text-paper">دخول</Link>;
  }
  const [isGuardian, unread] = await Promise.all([
    db.player.count({ where: { guardianPhone: user.phone } }).then((n) => n > 0),
    unreadCount(user.id),
  ]);
  return (
    <form action="/api/auth/logout" method="post" className="flex items-center gap-3">
      <Link href="/notifications" className="relative hover:text-paper" aria-label={unread ? `الإشعارات، ${unread} جديدة` : "الإشعارات"}>
        🔔{unread > 0 && <span className="absolute -top-2 -left-3 rounded-full bg-gold px-1.5 text-xs font-black text-ink">{unread}</span>}
      </Link>
      {user.role === "OFFICIAL" && <Link href="/stats" className="font-bold text-gold hover:text-paper">الأرقام</Link>}
      {isGuardian && <Link href="/guardian" className="font-bold text-gold hover:text-paper">أبنائي</Link>}
      {user.role === "ADMIN" && <><Link href="/admin" className="font-bold text-gold hover:text-paper">لوحة الإدارة</Link><Link href="/stats" className="font-bold text-gold hover:text-paper">الأرقام</Link></>}
      <span className="text-paper">{user.name || ROLE_LABELS[user.role]}</span>
      <button className="underline hover:text-paper">خروج</button>
    </form>
  );
}
