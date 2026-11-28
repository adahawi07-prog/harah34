"use client";

import { useState } from "react";
import { EVALUATION_CRITERIA, type CriterionKey } from "@/lib/constants";

type Row = { id: string; name: string; position: string; team: string };
type Scores = Record<CriterionKey, number> & { notes: string; include: boolean };

const criteria = Object.entries(EVALUATION_CRITERIA) as [CriterionKey, string][];

export default function EvaluationForm({ matchId, players }: { matchId: string; players: Row[] }) {
  const [scores, setScores] = useState<Record<string, Scores>>(() =>
    Object.fromEntries(
      players.map((p) => [p.id, { technical: 5, physical: 5, tactical: 5, discipline: 5, notes: "", include: false }]),
    ),
  );
  const [msg, setMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const set = (id: string, patch: Partial<Scores>) =>
    setScores((s) => ({ ...s, [id]: { ...s[id], ...patch, include: true } }));

  async function save() {
    const evaluations = Object.entries(scores)
      .filter(([, s]) => s.include)
      .map(([playerId, s]) => ({
        playerId,
        technical: s.technical,
        physical: s.physical,
        tactical: s.tactical,
        discipline: s.discipline,
        notes: s.notes || undefined,
      }));
    if (evaluations.length === 0) return setMsg("قيّم لاعب واحد على الأقل");
    setSending(true);
    const res = await fetch("/api/evaluations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ matchId, evaluations }),
    });
    const data = await res.json();
    setSending(false);
    setMsg(res.ok ? `تم حفظ تقييم ${data.saved} لاعب` : (data.errors ?? ["صار خطأ"]).join("، "));
  }

  let lastTeam = "";
  return (
    <div className="space-y-4">
      {players.map((p) => {
        const s = scores[p.id];
        const header = p.team !== lastTeam ? <h2 className="pt-4 text-2xl font-black">{(lastTeam = p.team)}</h2> : null;
        return (
          <div key={p.id}>
            {header}
            <div className={`card mt-3 space-y-3 ${s.include ? "!border-pitch" : ""}`}>
              <div className="flex items-center justify-between">
                <p className="font-bold">{p.name} <span className="text-sm font-normal text-muted">· {p.position}</span></p>
                {s.include && <span className="text-sm font-bold text-pitch-text">سيُحفظ</span>}
              </div>
              <div className="grid gap-3 md:grid-cols-4">
                {criteria.map(([k, label]) => (
                  <label key={k} className="block text-sm">
                    <span className="flex justify-between font-bold">{label}<span className="text-pitch-text">{s[k]}/10</span></span>
                    <input
                      type="range" min={1} max={10} step={1} value={s[k]}
                      onChange={(e) => set(p.id, { [k]: Number(e.target.value) } as Partial<Scores>)}
                      className="w-full accent-[#1FA463]"
                    />
                  </label>
                ))}
              </div>
              <input className="input text-sm" placeholder="ملاحظة (اختياري)" value={s.notes} onChange={(e) => set(p.id, { notes: e.target.value })} />
            </div>
          </div>
        );
      })}
      <div className="sticky bottom-4 flex items-center gap-4">
        <button className="btn" onClick={save} disabled={sending}>{sending ? "جاري الحفظ..." : "حفظ التقييمات"}</button>
        {msg && <p className="card !py-2 text-sm">{msg}</p>}
      </div>
    </div>
  );
}
