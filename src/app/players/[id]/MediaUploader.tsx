"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

const ACCEPT = "image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm";

/** رفع صورة أو مقطع مباشرة إلى التخزين مع شريط تقدم، ثم تفعيله بعد التحقق */
export default function MediaUploader({ playerId, matches }: { playerId: string; matches: { id: string; label: string }[] }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [matchId, setMatchId] = useState(matches[0]?.id ?? "");
  const [caption, setCaption] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);

  async function post(url: string, body?: object) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.errors?.[0] ?? "صار خطأ");
    return data;
  }

  function put(url: string, file: File, headers: Record<string, string>) {
    return new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", url);
      for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
      xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error("تعذّر رفع الملف")));
      xhr.onerror = () => reject(new Error("انقطع الاتصال أثناء الرفع"));
      xhr.send(file);
    });
  }

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return setMsg({ error: "اختر صورة أو مقطعًا" });
    setMsg(null);
    setProgress(0);
    try {
      const { mediaId, uploadUrl, headers } = await post("/api/media/upload-url", {
        playerId, matchId, contentType: file.type, size: file.size, caption: caption || undefined,
      });
      await put(uploadUrl, file, headers);
      await post(`/api/media/${mediaId}/complete`);
      setMsg({ ok: "تم الرفع" });
      setCaption("");
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    } catch (err) {
      setMsg({ error: (err as Error).message });
    } finally {
      setProgress(null);
    }
  }

  const busy = progress !== null;
  return (
    <form onSubmit={upload} className="card grid gap-3 md:grid-cols-2">
      <label>
        <span className="label">المباراة</span>
        <select className="input" value={matchId} onChange={(e) => setMatchId(e.target.value)} required disabled={busy}>
          {matches.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
      </label>
      <label>
        <span className="label">وصف قصير (اختياري)</span>
        <input className="input" maxLength={140} value={caption} onChange={(e) => setCaption(e.target.value)} disabled={busy} />
      </label>
      <label className="md:col-span-2">
        <span className="label">الصورة أو المقطع</span>
        <input ref={fileRef} type="file" accept={ACCEPT} className="input" required disabled={busy} />
        <span className="mt-1 block text-sm text-muted">الصور حتى 10 ميقابايت، والمقاطع حتى 150 ميقابايت.</span>
      </label>
      {busy && (
        <div className="md:col-span-2" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-2 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-pitch transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-1 text-sm text-muted">{progress}%</p>
        </div>
      )}
      {msg?.error && <p role="alert" className="text-sm font-bold text-red-800 md:col-span-2">{msg.error}</p>}
      {msg?.ok && <p role="status" className="text-sm font-bold text-pitch-text md:col-span-2">{msg.ok}</p>}
      <button className="btn md:justify-self-start" disabled={busy || !matchId}>{busy ? "جاري الرفع..." : "رفع"}</button>
    </form>
  );
}
