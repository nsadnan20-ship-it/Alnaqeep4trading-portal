import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { createOwnerAdmin, getOwnerBootstrapStatus } from "@/lib/create-owner-admin.functions";
import { ShieldCheck, Lock } from "lucide-react";
import { generateTempPassword, rejectWeakPassword, PASSWORD_RULE_MESSAGES } from "@/lib/security/temp-password";

export const Route = createFileRoute("/setup-owner")({
  head: () => ({
    meta: [
      { title: "إعداد المالك | بوابة العامري" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: SetupOwner,
});

function SetupOwner() {
  const [msg, setMsg] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState<boolean | null>(null);
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  // الحالة تأتي من الخادم — لا يمكن تجاوزها من المتصفح.
  useEffect(() => {
    void (async () => {
      try {
        const s = await getOwnerBootstrapStatus();
        setLocked(s.locked);
      } catch {
        setLocked(true);
      }
    })();
  }, []);

  const run = async () => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 9) return setMsg("أدخل رقم هاتف صحيح.");
    if (password !== confirm) return setMsg("كلمتا المرور غير متطابقتين.");
    if (password.length < 12) return setMsg("كلمة مرور المالك يجب ألا تقل عن 12 محرفًا.");
    const weak = rejectWeakPassword(password, digits, fullName);
    if (weak) return setMsg(PASSWORD_RULE_MESSAGES[weak] ?? weak);
    setBusy(true);
    try {
      const r = await createOwnerAdmin({ data: { phone: digits, password, full_name: fullName } });
      setMsg(`تم! معرف المستخدم: ${r.userId}`);
      setLocked(true);
    } catch (e: any) {
      const code = String(e?.message ?? "");
      const isLocked = code.includes("locked") || code.includes("already");
      setMsg(isLocked ? "هذه العملية مقفلة نهائيًا — تم إنشاء المالك مسبقًا." : code || "تعذر التنفيذ.");
      if (isLocked) setLocked(true);
    } finally {
      setBusy(false);
    }
  };

  if (locked === null) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">جارٍ التحقق...</div>;
  }

  if (locked) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" dir="rtl">
        <div className="max-w-md w-full bg-card border rounded-2xl p-6 space-y-3 text-center">
          <div className="w-14 h-14 mx-auto rounded-full bg-muted flex items-center justify-center">
            <Lock className="w-7 h-7 text-muted-foreground" />
          </div>
          <h1 className="text-xl font-bold">هذه الصفحة مقفلة</h1>
          <p className="text-sm text-muted-foreground">
            تم إنشاء حساب المالك مسبقًا. لا يمكن تنفيذ إعداد المالك أكثر من مرة واحدة.
          </p>
          {msg && <p className="text-sm">{msg}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6" dir="rtl">
      <div className="max-w-md w-full bg-card border rounded-2xl p-6 space-y-4 text-center">
        <div className="w-14 h-14 mx-auto rounded-full bg-primary/10 flex items-center justify-center">
          <ShieldCheck className="w-7 h-7 text-primary" />
        </div>
        <h1 className="text-xl font-bold">إعداد حساب المالك</h1>
        <p className="text-sm text-muted-foreground">
          عملية لمرة واحدة فقط. بعد تنفيذها تُقفل هذه الصفحة نهائيًا،
          ولن يمكن إنشاء أو ترقية أي مدير من هنا مرة أخرى. كلمة المرور تختارها أنت الآن
          ولا تُخزَّن في الكود إطلاقًا.
        </p>
        <div className="space-y-2 text-right" dir="rtl">
          <input placeholder="الاسم الكامل" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full h-11 rounded-lg border bg-background px-3" />
          <input placeholder="رقم الهاتف" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full h-11 rounded-lg border bg-background px-3 text-right" />
          <div className="flex gap-2">
            <input placeholder="كلمة المرور (12 محرفًا فأكثر)" type="text" value={password} onChange={(e) => setPassword(e.target.value)} className="flex-1 h-11 rounded-lg border bg-background px-3" />
            <button type="button" onClick={() => { const p = generateTempPassword(16); setPassword(p); setConfirm(p); }} className="h-11 px-3 rounded-lg border text-sm font-semibold whitespace-nowrap">توليد قوية</button>
          </div>
          <input placeholder="تأكيد كلمة المرور" type="text" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="w-full h-11 rounded-lg border bg-background px-3" />
        </div>
        <button
          onClick={run}
          disabled={busy}
          className="w-full h-11 rounded-lg bg-primary text-primary-foreground font-semibold disabled:opacity-60"
        >
          {busy ? "..." : "تنفيذ الآن"}
        </button>
        {msg && <p className="text-sm">{msg}</p>}
      </div>
    </div>
  );
}
