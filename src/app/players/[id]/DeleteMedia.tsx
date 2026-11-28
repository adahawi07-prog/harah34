"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function DeleteMedia({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="text-sm text-red-800 underline disabled:opacity-50"
      disabled={busy}
      onClick={async () => {
        if (!window.confirm("حذف هذا الملف نهائيًا؟")) return;
        setBusy(true);
        const res = await fetch(`/api/media/${id}`, { method: "DELETE" });
        setBusy(false);
        if (res.ok) router.refresh();
        else window.alert((await res.json().catch(() => ({}))).errors?.[0] ?? "تعذّر الحذف");
      }}
    >
      حذف
    </button>
  );
}
