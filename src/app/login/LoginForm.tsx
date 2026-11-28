"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function post(url: string, body: object) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.errors?.[0] ?? "صار خطأ، حاول مرة ثانية");
        if (data.retryAfterSec) setWait(data.retryAfterSec);
      }
      return res.ok ? data : null;
    } catch {
      setError("تأكد من اتصالك بالإنترنت وحاول مرة ثانية");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    if (await post("/api/auth/request-otp", { phone })) {
      setStep("code");
      setCode("");
      setWait(60);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (await post("/api/auth/verify-otp", { phone, code })) {
      router.replace(next);
      router.refresh();
    }
  }

  return step === "phone" ? (
    <form onSubmit={sendCode} className="card space-y-4">
      <label className="block">
        <span className="label">رقم الجوال</span>
        <input
          className="input text-lg"
          dir="ltr"
          inputMode="tel"
          autoComplete="tel"
          placeholder="05XXXXXXXX"
          required
          autoFocus
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </label>
      <p className="text-sm text-muted">سنرسل لك رمز تحقق برسالة نصية.</p>
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <button className="btn w-full" disabled={busy || wait > 0}>
        {busy ? "جاري الإرسال..." : wait > 0 ? `أرسل الرمز (${wait})` : "أرسل الرمز"}
      </button>
    </form>
  ) : (
    <form onSubmit={verify} className="card space-y-4">
      <p>
        أرسلنا رمزًا من 6 أرقام إلى <span dir="ltr" className="font-bold">{phone}</span>
      </p>
      <label className="block">
        <span className="label">رمز التحقق</span>
        <input
          className="input text-center text-2xl tracking-[0.5em]"
          dir="ltr"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </label>
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <button className="btn w-full" disabled={busy}>{busy ? "جاري التحقق..." : "دخول"}</button>
      <div className="flex justify-between text-sm">
        <button type="button" className="text-pitch-text underline" onClick={() => { setStep("phone"); setError(null); }}>
          تغيير الرقم
        </button>
        <button type="button" className="text-pitch-text underline disabled:text-muted disabled:no-underline" disabled={busy || wait > 0} onClick={() => sendCode()}>
          {wait > 0 ? `إعادة الإرسال بعد ${wait} ثانية` : "إعادة إرسال الرمز"}
        </button>
      </div>
    </form>
  );
}
