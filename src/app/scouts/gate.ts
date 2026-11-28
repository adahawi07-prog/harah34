import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { subscriptionActive } from "@/lib/subscription";

/** حالة الكشّاف: معتمد؟ اشتراكه ساري؟ (الإدارة تمر دائمًا) */
export async function scoutStatus(user: User) {
  if (user.role === "ADMIN") return { verified: true, active: true, subscribedTo: null as Date | null };
  const p = await db.scoutProfile.findUnique({ where: { userId: user.id } });
  return { verified: !!p?.verified, active: !!p?.verified && subscriptionActive(p.subscribedTo), subscribedTo: p?.subscribedTo ?? null };
}
