import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { AGE_GROUPS, PITCH_TYPES, TEAM_SIZE } from "@/lib/constants";
import { CONSENT_SCOPES } from "@/lib/consent";
import { formatSaudiPhone } from "@/lib/phone";
import { teamConsentStatus } from "@/lib/consent-service";
import ActionForm from "@/components/ActionForm";
import { resendConsent, setTeamStatus } from "../../actions";
import { APPROVAL_LABELS, badge, dateFmt } from "../../labels";

export const dynamic = "force-dynamic";

const RESEND_LABELS = { none: "لم يُرسل رابط", failed: "فشل الإرسال", expired: "انتهى الرابط", pending: "لم يرد بعد" } as const;

export default async function AdminTeam({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const team = await db.team.findUnique({
    where: { id },
    include: { manager: { select: { name: true, phone: true } }, season: { select: { name: true } } },
  });
  if (!team) notFound();
  const players = await teamConsentStatus(id);
  const consented = players.filter((p) => p.hasParticipation).length;
  const resendable = players.filter((p) => p.resend).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black">{team.name}</h1>
          <p className="text-muted">
            {team.neighborhood}، {team.governorate} · {AGE_GROUPS[team.ageGroup].label} · {team.season.name}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-bold ${badge(team.status)}`}>{APPROVAL_LABELS[team.status]}</span>
      </div>

      <section className="card grid gap-2 text-sm md:grid-cols-2">
        <p>المسؤول: <b>{team.manager.name || "—"}</b> · <span dir="ltr">{formatSaudiPhone(team.manager.phone)}</span></p>
        <p>الملعب: {PITCH_TYPES[team.pitchType]} {team.pitchMapUrl && <a className="text-pitch-text underline" href={team.pitchMapUrl} target="_blank" rel="noopener noreferrer">الموقع</a>}</p>
        <p>تاريخ التسجيل: {dateFmt.format(team.createdAt)}</p>
        <p>وافق أولياء أمور <b>{consented}</b> من {players.length} لاعبين</p>
      </section>

      <section className="flex flex-wrap gap-3">
        {team.status !== "APPROVED" && (
          <ActionForm action={setTeamStatus.bind(null, id, "APPROVED")} className="flex flex-wrap items-center gap-2"
            confirm={consented < TEAM_SIZE.min ? `وافق أولياء أمور ${consented} لاعبين فقط، والحد الأدنى للفريق ${TEAM_SIZE.min}. تعتمد الفريق؟` : undefined}>
            <button className="btn">اعتماد الفريق</button>
          </ActionForm>
        )}
        {team.status !== "REJECTED" && (
          <ActionForm action={setTeamStatus.bind(null, id, "REJECTED")} confirm="ترفض هذا الفريق؟" className="flex flex-wrap items-center gap-2">
            <button className="btn !bg-transparent !text-red-800 ring-1 ring-red-300">رفض</button>
          </ActionForm>
        )}
        {team.status !== "PENDING" && (
          <ActionForm action={setTeamStatus.bind(null, id, "PENDING")} className="flex flex-wrap items-center gap-2">
            <button className="btn !bg-transparent !text-ink ring-1 ring-line">إعادة للمراجعة</button>
          </ActionForm>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-black">اللاعبون وموافقات أولياء الأمور</h2>
          <ActionForm action={resendConsent.bind(null, id)} className="flex flex-wrap items-center gap-2"
            confirm={`ستُرسل رسالة جديدة إلى ${resendable} من أولياء الأمور. متأكد؟`}>
            <button className="btn !px-4 !py-2 text-sm" disabled={resendable === 0}>إعادة إرسال الروابط ({resendable})</button>
          </ActionForm>
        </div>
        <p className="text-sm text-muted">لا يُعاد الإرسال لمن وافق أو رفض، ولا لمن وصله رابط خلال آخر 24 ساعة.</p>
        <ul className="card divide-y divide-line !p-0">
          {players.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <div>
                <Link href={`/players/${p.id}`} className="font-bold underline decoration-line underline-offset-4">{p.fullName}</Link>
                {p.idVerified && <span className="mr-2 text-xs font-bold text-pitch-text">✓ موثّق</span>}
                <p className="text-muted" dir="ltr">{formatSaudiPhone(p.guardianPhone)}</p>
              </div>
              <div className="text-left">
                {p.hasParticipation ? (
                  <p className="font-bold text-pitch-text">وافق: {p.scopes.map((s) => CONSENT_SCOPES[s].label).join("، ")}</p>
                ) : p.declined ? (
                  <p className="font-bold text-red-800">رفض المشاركة</p>
                ) : (
                  <p className="font-bold text-ink">{p.resend ? RESEND_LABELS[p.resend] : "أُرسل الرابط، بانتظار الرد"}</p>
                )}
                {p.latest?.sentAt && <p className="text-muted">آخر رابط: {dateFmt.format(p.latest.sentAt)}</p>}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
