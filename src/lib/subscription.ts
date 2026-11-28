// اشتراكات الكشّافين (منطق خالص)

export type PlanKey = "monthly" | "yearly";

/** الأسعار بالهللة. تُضبط من المتغيرات SCOUT_PRICE_MONTHLY و SCOUT_PRICE_YEARLY (بالريال) */
export function plans(env: Record<string, string | undefined> = process.env): Record<PlanKey, { label: string; days: number; amount: number }> {
  const riyal = (v: string | undefined, d: number) => Math.round((Number(v) > 0 ? Number(v) : d) * 100);
  return {
    monthly: { label: "شهري", days: 30, amount: riyal(env.SCOUT_PRICE_MONTHLY, 499) },
    yearly: { label: "سنوي", days: 365, amount: riyal(env.SCOUT_PRICE_YEARLY, 4990) },
  };
}

export function isPlan(v: unknown): v is PlanKey {
  return v === "monthly" || v === "yearly";
}

/** الاشتراكات مفعّلة إلا إذا ضُبط SCOUT_SUBSCRIPTIONS=off (مثلًا في الدوري التجريبي المجاني) */
export function subscriptionsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.SCOUT_SUBSCRIPTIONS !== "off";
}

export function subscriptionActive(subscribedTo: Date | null | undefined, now = new Date(), env: Record<string, string | undefined> = process.env): boolean {
  if (!subscriptionsEnabled(env)) return true;
  return !!subscribedTo && subscribedTo.getTime() > now.getTime();
}

/** التجديد قبل الانتهاء يُضاف لنهاية الاشتراك الحالي، لا يضيع منه يوم */
export function extendSubscription(current: Date | null, days: number, now = new Date()): Date {
  const base = current && current.getTime() > now.getTime() ? current : now;
  return new Date(base.getTime() + days * 86_400_000);
}

export function formatSar(halalas: number): string {
  return `${(halalas / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })} ريال`;
}
