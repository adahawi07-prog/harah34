"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import type { ActionState } from "@/lib/action-state";

type P = { id: string; name: string; teamId: string };
type Team = { id: string; name: string };

/** تسجيل هدف أو بطاقة بسرعة من الجوال أثناء المباراة */
export default function EventForm({
  action,
  teams,
  players,
}: {
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  teams: [Team, Team];
  players: P[];
}) {
  const [type, setType] = useState("GOAL");
  const [playerId, setPlayerId] = useState("");
  const teamId = players.find((p) => p.id === playerId)?.teamId;

  return (
    <ActionForm action={action} className="card grid gap-3" resetOnSuccess>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="نوع الحدث">
        {[
          ["GOAL", "⚽ هدف"],
          ["YELLOW_CARD", "🟨 صفراء"],
          ["RED_CARD", "🟥 حمراء"],
        ].map(([v, l]) => (
          <label key={v} className={`cursor-pointer rounded-xl border-2 py-3 text-center font-bold ${type === v ? "border-pitch bg-pitch/10" : "border-line"}`}>
            <input type="radio" name="type" value={v} checked={type === v} onChange={() => setType(v)} className="sr-only" />
            {l}
          </label>
        ))}
      </div>
      <label>
        <span className="label">اللاعب</span>
        <select name="playerId" className="input text-lg" required value={playerId} onChange={(e) => setPlayerId(e.target.value)}>
          <option value="">اختر اللاعب</option>
          {teams.map((t) => (
            <optgroup key={t.id} label={t.name}>
              {players.filter((p) => p.teamId === t.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-[2fr_1fr] gap-3">
        <label className={type === "GOAL" ? "" : "invisible"}>
          <span className="label">صانع الهدف (اختياري)</span>
          <select name="assistPlayerId" className="input" disabled={type !== "GOAL" || !teamId} defaultValue="">
            <option value="">بدون</option>
            {players.filter((p) => p.teamId === teamId && p.id !== playerId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label>
          <span className="label">الدقيقة</span>
          <input name="minute" type="number" inputMode="numeric" min={0} max={130} className="input" />
        </label>
      </div>
      <button className="btn w-full text-lg">تسجيل</button>
    </ActionForm>
  );
}
