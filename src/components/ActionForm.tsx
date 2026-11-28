"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import type { ActionState } from "@/lib/action-state";

/**
 * نموذج يستدعي Server Action ويعرض نتيجتها. يعطّل الحقول أثناء الإرسال.
 * confirm: رسالة تأكيد قبل الإرسال (للإجراءات المهمة مثل إنهاء المباراة).
 * resetOnSuccess: يفرّغ الحقول بعد النجاح فقط، وتبقى كما هي عند الخطأ.
 */
export default function ActionForm({
  action,
  children,
  className,
  confirm,
  resetOnSuccess,
}: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  confirm?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnSuccess && state?.ok) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={ref}
      className={className}
      // نرسل يدويًا بدل action={...} لأن React يفرّغ النموذج بعد كل إرسال، فيضيع ما كتبه المستخدم عند الخطأ
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {state?.error && <p role="alert" className="basis-full text-sm font-bold text-red-800">{state.error}</p>}
      {state?.ok && <p role="status" className="basis-full text-sm font-bold text-pitch-text">{state.ok}</p>}
    </form>
  );
}
