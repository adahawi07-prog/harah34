"use client";

import { useState } from "react";
import { AGE_GROUPS, JAZAN_GOVERNORATES, PITCH_TYPES, POSITIONS, TEAM_SIZE } from "@/lib/constants";
import type { PositionKey } from "@/lib/constants";

type PlayerRow = { fullName: string; birthYear: string; position: PositionKey; guardianPhone: string };

const emptyPlayer = (): PlayerRow => ({ fullName: "", birthYear: "", position: "MIDFIELDER", guardianPhone: "" });

const consentItems = [
  ["guardiansApproved", "أقرّ أن أرقام أولياء الأمور صحيحة، وأنهم على علم بالتسجيل. ستصل لكل ولي أمر رسالة فيها رابط للموافقة على مشاركة ابنه."],
  ["agesCorrect", "أقرّ بصحة أعمار اللاعبين، وألتزم بإحضار ما يثبتها عند الطلب."],
  ["mediaRules", "أوافق على تصوير المباريات، ولا تُنشر صور أي لاعب قاصر إلا بموافقة ولي أمره."],
  ["leagueRules", "ألتزم بلوائح الدوري وقرارات المدربين المشرفين، وبالروح الرياضية."],
] as const;

export default function RegisterForm({ managerName, managerPhoneMasked }: { managerName: string; managerPhoneMasked: string }) {
  const [team, setTeam] = useState({
    name: "",
    governorate: "",
    neighborhood: "",
    ageGroup: "U2009_2011",
    managerName,
    pitchType: "GRASS",
    pitchMapUrl: "",
  });
  const [players, setPlayers] = useState<PlayerRow[]>(Array.from({ length: TEAM_SIZE.min }, emptyPlayer));
  const [captain, setCaptain] = useState(0);
  const [consents, setConsents] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [done, setDone] = useState<{ teamName: string; sent: number; failed: number } | null>(null);
  const [sending, setSending] = useState(false);

  const updatePlayer = (i: number, patch: Partial<PlayerRow>) =>
    setPlayers((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setErrors([]);
    const res = await fetch("/api/teams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...team,
        players: players.map((p, i) => ({ ...p, birthYear: Number(p.birthYear), isCaptain: i === captain })),
        consents,
      }),
    });
    const data = await res.json();
    setSending(false);
    if (res.ok) setDone({ teamName: data.teamName, ...data.consentSms });
    else setErrors(data.errors ?? ["صار خطأ، حاول مرة ثانية"]);
  }

  if (done) {
    return (
      <div className="card text-center">
        <h1 className="text-3xl font-black text-pitch-text">تم تسجيل فريق {done.teamName}</h1>
        <p className="mt-3">
          أرسلنا رابط الموافقة إلى {done.sent} من أولياء الأمور.
          {done.failed > 0 && ` تعذّر الإرسال إلى ${done.failed}، وسنعيد المحاولة.`}
        </p>
        <p className="mt-2 text-muted">
          لا يُفعّل اللاعب حتى يوافق ولي أمره، فذكّرهم بفتح الرابط. الفريق بانتظار اعتماد الإدارة، وسنتواصل معك بموعد أول مباراة.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      <h1 className="text-4xl font-black">سجّل فريق حارتك</h1>

      <section className="card grid gap-4 md:grid-cols-2">
        <h2 className="text-xl font-bold md:col-span-2">بيانات الفريق</h2>
        <Field label="اسم الفريق">
          <input className="input" required value={team.name} onChange={(e) => setTeam({ ...team, name: e.target.value })} />
        </Field>
        <Field label="المحافظة">
          <select className="input" required value={team.governorate} onChange={(e) => setTeam({ ...team, governorate: e.target.value })}>
            <option value="">اختر المحافظة</option>
            {JAZAN_GOVERNORATES.map((g) => <option key={g}>{g}</option>)}
          </select>
        </Field>
        <Field label="اسم الحي أو القرية">
          <input className="input" required value={team.neighborhood} onChange={(e) => setTeam({ ...team, neighborhood: e.target.value })} />
        </Field>
        <Field label="الفئة العمرية">
          <select className="input" value={team.ageGroup} onChange={(e) => setTeam({ ...team, ageGroup: e.target.value })}>
            {Object.entries(AGE_GROUPS).map(([k, g]) => <option key={k} value={k}>{g.label}</option>)}
          </select>
        </Field>
        <Field label="اسم مسؤول الفريق">
          <input className="input" required value={team.managerName} onChange={(e) => setTeam({ ...team, managerName: e.target.value })} />
        </Field>
        <Field label="جوال مسؤول الفريق">
          <input className="input bg-paper" dir="ltr" value={managerPhoneMasked} readOnly aria-describedby="phone-note" />
          <span id="phone-note" className="mt-1 block text-sm text-muted">رقمك الذي سجّلت الدخول به.</span>
        </Field>
        <Field label="هل عند الفريق ملعب؟">
          <select className="input" value={team.pitchType} onChange={(e) => setTeam({ ...team, pitchType: e.target.value })}>
            {Object.entries(PITCH_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="رابط موقع الملعب (اختياري)">
          <input className="input" dir="ltr" type="url" value={team.pitchMapUrl} onChange={(e) => setTeam({ ...team, pitchMapUrl: e.target.value })} />
        </Field>
      </section>

      <section className="card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">اللاعبون ({players.length})</h2>
          <button
            type="button"
            className="btn !px-4 !py-2 text-sm"
            disabled={players.length >= TEAM_SIZE.max}
            onClick={() => setPlayers((ps) => [...ps, emptyPlayer()])}
          >
            إضافة لاعب
          </button>
        </div>
        {players.map((p, i) => (
          <div key={i} className="grid gap-2 border-b border-line pb-4 md:grid-cols-[2fr_1fr_1fr_1.5fr_auto]">
            <input className="input" placeholder="الاسم الثلاثي" required value={p.fullName} onChange={(e) => updatePlayer(i, { fullName: e.target.value })} />
            <input className="input" placeholder="سنة الميلاد" inputMode="numeric" required value={p.birthYear} onChange={(e) => updatePlayer(i, { birthYear: e.target.value })} />
            <select className="input" value={p.position} onChange={(e) => updatePlayer(i, { position: e.target.value as PositionKey })}>
              {Object.entries(POSITIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input className="input" dir="ltr" placeholder="جوال ولي الأمر 05XXXXXXXX" inputMode="tel" required value={p.guardianPhone} onChange={(e) => updatePlayer(i, { guardianPhone: e.target.value })} />
            <div className="flex items-center gap-3 text-sm">
              <label className="flex items-center gap-1">
                <input type="radio" name="captain" checked={captain === i} onChange={() => setCaptain(i)} /> كابتن
              </label>
              {players.length > TEAM_SIZE.min && (
                <button type="button" className="text-muted underline" onClick={() => {
                  setPlayers((ps) => ps.filter((_, j) => j !== i));
                  if (captain >= i && captain > 0) setCaptain(captain - 1);
                }}>
                  حذف
                </button>
              )}
            </div>
          </div>
        ))}
      </section>

      <section className="card space-y-3">
        <h2 className="text-xl font-bold">الإقرارات</h2>
        {consentItems.map(([key, text]) => (
          <label key={key} className="flex items-start gap-2">
            <input type="checkbox" className="mt-1.5" checked={!!consents[key]} onChange={(e) => setConsents({ ...consents, [key]: e.target.checked })} />
            <span>{text}</span>
          </label>
        ))}
      </section>

      {errors.length > 0 && (
        <ul className="card !border-red-300 list-disc space-y-1 pr-8 text-red-800">
          {errors.map((er) => <li key={er}>{er}</li>)}
        </ul>
      )}

      <button className="btn w-full md:w-auto" disabled={sending}>
        {sending ? "جاري التسجيل..." : "سجّل الفريق"}
      </button>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}
