import { db } from "@/lib/db";
import ActionForm from "@/components/ActionForm";
import { addToList, requestContact } from "@/app/scouts/actions";

const dateFmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { timeZone: "Asia/Riyadh", dateStyle: "medium" });
const STATUS = { PENDING: "بانتظار رد ولي الأمر", ACCEPTED: "وافق ولي الأمر وأرسلنا له رقمك", DECLINED: "اعتذر ولي الأمر" } as const;

/** أدوات الكشّاف في ملف اللاعب: القوائم المختصرة وطلب التواصل عبر ولي الأمر */
export default async function ScoutPanel({ playerId, scoutId }: { playerId: string; scoutId: string }) {
  const [lists, inLists, requests] = await Promise.all([
    db.shortlist.findMany({ where: { scoutId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.shortlistItem.findMany({ where: { playerId, shortlist: { scoutId } }, select: { shortlist: { select: { name: true } } } }),
    db.scoutContactRequest.findMany({ where: { playerId, scoutId }, orderBy: { createdAt: "desc" }, take: 5 }),
  ]);
  const pending = requests.some((r) => r.status === "PENDING");

  return (
    <section className="grid gap-3 md:grid-cols-2">
      <div className="card space-y-3">
        <h2 className="text-xl font-black">إضافة إلى قائمة مختصرة</h2>
        {inLists.length > 0 && <p className="text-sm text-pitch-text">موجود في: {inLists.map((i) => i.shortlist.name).join("، ")}</p>}
        <ActionForm action={addToList.bind(null, playerId)} className="grid gap-2">
          {lists.length > 0 && (
            <select name="listId" className="input" defaultValue={lists[0].id}>
              {lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              <option value="">قائمة جديدة…</option>
            </select>
          )}
          <input name="newList" className="input" placeholder={lists.length ? "اسم القائمة الجديدة (إن اخترتها)" : "اسم القائمة"} maxLength={60} />
          <input name="note" className="input" placeholder="ملاحظة خاصة (اختياري)" maxLength={300} />
          <button className="btn !px-4 !py-2 text-sm justify-self-start">إضافة</button>
        </ActionForm>
      </div>

      <div className="card space-y-3">
        <h2 className="text-xl font-black">طلب تواصل</h2>
        <p className="text-sm text-muted">يصل طلبك لولي الأمر برسالة نصية. لا نعرض رقمه لأحد؛ إذا وافق نرسل له رقمك ليتواصل معك.</p>
        {requests.map((r) => (
          <p key={r.id} className="rounded-xl bg-paper px-3 py-2 text-sm">
            <b>{STATUS[r.status]}</b> · {dateFmt.format(r.createdAt)}
          </p>
        ))}
        {!pending && (
          <ActionForm action={requestContact.bind(null, playerId)} className="grid gap-2" resetOnSuccess confirm="إرسال الطلب لولي الأمر؟">
            <textarea name="message" className="input min-h-28" required minLength={20} maxLength={500}
              placeholder="عرّف بنفسك وبجهتك، ولماذا تريد التواصل. بدون أرقام أو روابط." />
            <button className="btn !px-4 !py-2 text-sm justify-self-start">إرسال الطلب</button>
          </ActionForm>
        )}
      </div>
    </section>
  );
}
