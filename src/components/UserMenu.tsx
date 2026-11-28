import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";

const ROLE_LABELS = { ADMIN: "الإدارة", COACH: "مدرب", TEAM_MANAGER: "مسؤول فريق", GUARDIAN: "ولي أمر", SCOUT: "كشّاف" } as const;

export default async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) {
    return <Link href="/login" className="rounded-full bg-pitch-text px-4 py-1.5 text-paper">دخول</Link>;
  }
  return (
    <form action="/api/auth/logout" method="post" className="flex items-center gap-3">
      {user.role === "ADMIN" && <Link href="/admin" className="font-bold text-gold hover:text-paper">لوحة الإدارة</Link>}
      <span className="text-paper">{user.name || ROLE_LABELS[user.role]}</span>
      <button className="underline hover:text-paper">خروج</button>
    </form>
  );
}
