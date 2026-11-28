import Link from "next/link";
import type { ConsentScope } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { CONSENT_SCOPES } from "@/lib/consent";
import ActionForm from "@/components/ActionForm";
import { answerContact, setConsent } from "./actions";

export const dynamic = "force-dynamic";

const ORDER: ConsentScope[] = ["PARTICIPATION", "MEDIA", "SCOUT_VISIBLE"];

export default async function GuardianPage() {
  const user = await requirePageRole("/guardian");
  const children = await db.player.findMany({
    where: { guardianPhone: user.phone },
    orderBy: { fullName: "asc" },
    select: {
      id: true, fullName: true, birthYear: true,
      team: { select: { name: true, governorate: true } },
      consents: { where: { revokedAt: null }, select: { scope: true } },
      _count: { select: { media: { where: { status: "READY" } } } },
      contactRequests: {
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true, message: true, status: true, createdAt: true,
          scout: { select: { name: true, scoutProfile: { select: { organization: true } } } },
        },
      },
    },
  });
  const pendingTotal = children.reduce((n, c) => n + c.contactRequests.filter((r) => r.status === "PENDING").length, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl font-black">أبنائي</h1>
        <p className="text-muted">اللاعبون المسجّلون برقم جوالك. تقدر تغيّر موافقاتك في أي وقت.</p>
      </div>
      {pendingTotal > 0 && <p className="card !border-gold font-bold">لديك {pendingTotal} طلب تواصل من كشّافين بانتظار ردك.</p>}
      {children.length === 0 && <p className="card text-muted">لا يوجد لاعبون مسجّلون برقمك.</p>}
      {children.map((c) => {
        const active = new Set(c.consents.map((x) => x.scope));
        return (
          <section key={c.id} className="card space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-2xl font-black">{c.fullName}</h2>
                <p className="text-sm text-muted">مواليد {c.birthYear} · {c.team.name}، {c.team.governorate}</p>
              </div>
              <Link href={`/players/${c.id}`} className="btn !px-4 !py-2 text-sm">ملفه</Link>
            </div>
            <ul className="divide-y divide-line">
              {ORDER.map((scope) => {
                const on = active.has(scope);
                const blocked = scope !== "PARTICIPATION" && !active.has("PARTICIPATION");
                return (
                  <li key={scope} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="max-w-md">
                      <p className="font-bold">{CONSENT_SCOPES[scope].label} {on ? <span className="text-pitch-text">✓ موافق</span> : <span className="text-muted">· غير موافق</span>}</p>
                      <p className="text-sm text-muted">{CONSENT_SCOPES[scope].description}</p>
                      {scope === "MEDIA" && on && c._count.media > 0 && (
                        <p className="text-sm text-muted">سحبها يخفي {c._count.media} صور ومقاطع فورًا.</p>
                      )}
                    </div>
                    <ActionForm
                      action={setConsent.bind(null, c.id, scope, !on)}
                      className="flex flex-wrap items-center gap-2"
                      confirm={on ? (scope === "PARTICIPATION" ? `سحب موافقة المشاركة يوقف ${c.fullName} عن اللعب والتقييم ويخفي ملفه عن الكشّافين. متأكد؟` : "سحب هذه الموافقة؟") : undefined}
                    >
                      <button
                        className={`btn !px-4 !py-2 text-sm ${on ? "!bg-transparent !text-red-800 ring-1 ring-red-300" : ""}`}
                        disabled={!on && blocked}
                      >
                        {on ? "سحب الموافقة" : "أوافق"}
                      </button>
                    </ActionForm>
                  </li>
                );
              })}
            </ul>
            {c.contactRequests.length > 0 && (
              <div className="space-y-2 border-t border-line pt-4">
                <h3 className="text-lg font-black">طلبات تواصل الكشّافين</h3>
                <p className="text-sm text-muted">لا يرى الكشّاف رقمك. إذا وافقت نرسل لك رقمه برسالة، والتواصل بمبادرتك.</p>
                {c.contactRequests.map((r) => (
                  <div key={r.id} className="rounded-xl bg-paper p-3 text-sm">
                    <p className="font-bold">{r.scout.name} · {r.scout.scoutProfile?.organization}</p>
                    <p className="mt-1">{r.message}</p>
                    {r.status === "PENDING" ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <ActionForm action={answerContact.bind(null, r.id, true)} className="flex flex-wrap items-center gap-2"
                          confirm="سنرسل لك رقم الكشّاف برسالة نصية، ولن نعطيه رقمك. موافق؟">
                          <button className="btn !px-4 !py-2 text-sm">أوافق على التواصل</button>
                        </ActionForm>
                        <ActionForm action={answerContact.bind(null, r.id, false)} className="flex flex-wrap items-center gap-2">
                          <button className="btn !bg-transparent !px-4 !py-2 text-sm !text-ink ring-1 ring-line">أعتذر</button>
                        </ActionForm>
                      </div>
                    ) : (
                      <p className="mt-2 font-bold text-muted">{r.status === "ACCEPTED" ? "وافقت، وأرسلنا لك رقمه" : "اعتذرت"}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
