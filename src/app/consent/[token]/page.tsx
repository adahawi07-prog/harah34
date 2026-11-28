import type { Metadata } from "next";
import { findConsentRequest } from "@/lib/consent-service";
import { CONSENT_SCOPES } from "@/lib/consent";
import ConsentForm from "./ConsentForm";

export const dynamic = "force-dynamic";
// الرابط سري: لا يُرسل لمواقع أخرى ولا يُفهرس
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ConsentPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { req, state } = await findConsentRequest(token);

  if (state === "invalid" || !req) return <Notice title="الرابط غير صحيح" text="تأكد أنك فتحت الرابط كاملًا كما وصلك في الرسالة." />;
  if (state === "expired") return <Notice title="انتهت صلاحية الرابط" text="تواصل مع مسؤول الفريق ليرسل لك رابطًا جديدًا." />;
  if (state === "answered") {
    return (
      <Notice
        title={req.declined ? "سجّلنا رفضك للمشاركة" : "شكرًا، سجّلنا موافقتك"}
        text={req.declined ? "لن يشارك اللاعب في الدوري ولن تظهر بياناته." : `${req.player.fullName} جاهز للمشاركة مع فريق ${req.player.team.name}.`}
      />
    );
  }

  const p = req.player;
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <p className="font-display font-bold text-pitch-text">موافقة ولي الأمر</p>
        <h1 className="text-3xl font-black leading-snug">{p.fullName}</h1>
        <p className="text-muted">
          مواليد {p.birthYear} · فريق {p.team.name} ({p.team.neighborhood}، {p.team.governorate})
        </p>
      </div>
      <p>
        سجّل مسؤول فريق «{p.team.name}» ابنكم في دوري حارة 34 لاكتشاف المواهب. المباريات بإشراف مدربين معتمدين من
        الاتحاد السعودي لكرة القدم. لا نعرض رقم جوالك لأي أحد.
      </p>
      <ConsentForm token={token} scopes={CONSENT_SCOPES} />
    </div>
  );
}

function Notice({ title, text }: { title: string; text: string }) {
  return (
    <div className="card mx-auto max-w-md space-y-2 text-center">
      <h1 className="text-2xl font-black">{title}</h1>
      <p className="text-muted">{text}</p>
    </div>
  );
}
