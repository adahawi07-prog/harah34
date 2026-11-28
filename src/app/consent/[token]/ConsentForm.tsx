"use client";

import { useState } from "react";
import type { CONSENT_SCOPES } from "@/lib/consent";

export default function ConsentForm({ token, scopes }: { token: string; scopes: typeof CONSENT_SCOPES }) {
  const [media, setMedia] = useState(false);
  const [scoutVisible, setScoutVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<"accept" | "decline" | null>(null);

  async function submit(decision: "accept" | "decline") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/consent/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, media, scoutVisible }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setResult(decision);
      else setError(data.errors?.[0] ?? "صار خطأ، حاول مرة ثانية");
    } catch {
      setError("تأكد من اتصالك بالإنترنت وحاول مرة ثانية");
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <div className="card text-center">
        <h2 className="text-2xl font-black text-pitch-text">{result === "accept" ? "شكرًا، سجّلنا موافقتك" : "سجّلنا رفضك للمشاركة"}</h2>
      </div>
    );
  }

  return (
    <div className="card space-y-4">
      <div className="rounded-xl bg-paper p-3">
        <p className="font-bold">{scopes.PARTICIPATION.label} (مطلوبة)</p>
        <p className="text-sm text-muted">{scopes.PARTICIPATION.description}</p>
      </div>
      <Option checked={media} onChange={setMedia} label={scopes.MEDIA.label} text={scopes.MEDIA.description} />
      <Option checked={scoutVisible} onChange={setScoutVisible} label={scopes.SCOUT_VISIBLE.label} text={scopes.SCOUT_VISIBLE.description} />
      <p className="text-sm text-muted">الموافقتان الأخيرتان اختياريتان، ويمكنك تغيير أي موافقة لاحقًا من صفحة «أبنائي» بعد الدخول برقم جوالك.</p>
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="button" className="btn flex-1" disabled={busy} onClick={() => submit("accept")}>
          أوافق على مشاركته
        </button>
        <button type="button" className="btn flex-1 !bg-transparent !text-ink ring-1 ring-line" disabled={busy} onClick={() => submit("decline")}>
          لا أوافق
        </button>
      </div>
    </div>
  );
}

function Option({ checked, onChange, label, text }: { checked: boolean; onChange: (v: boolean) => void; label: string; text: string }) {
  return (
    <label className="flex items-start gap-3">
      <input type="checkbox" className="mt-1.5 size-4" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block font-bold">{label}</span>
        <span className="block text-sm text-muted">{text}</span>
      </span>
    </label>
  );
}
