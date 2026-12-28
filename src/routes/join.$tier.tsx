import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { normalizePhone, phoneToEmail } from "@/lib/tiers";
import type { Tier } from "@/hooks/use-auth";
import { toast } from "sonner";
import { claimPasswordFingerprint, PASSWORD_REUSED_MESSAGE } from "@/lib/password-uniqueness.functions";

const VALID_TIERS: Tier[] = ["wholesale_wholesale", "wholesale", "retail"];

export const Route = createFileRoute("/join/$tier")({
  head: () => ({ meta: [{ title: "تسجيل حساب جديد | بوابة العامري" }] }),
  component: JoinPage,
});

function JoinPage() {
  const { tier } = useParams({ from: "/join/$tier" });
  const nav = useNavigate();
  const [fullName, setFullName] = useState("");
  const [shopName, setShopName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const isValid = VALID_TIERS.includes(tier as Tier);

  useEffect(() => {
    if (!isValid) toast.error("رابط الدعوة غير صالح");
  }, [isValid]);

  if (!isValid) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" dir="rtl">
        <div className="max-w-sm text-center">
          <h1 className="text-xl font-bold">رابط دعوة غير صالح</h1>
          <p className="text-muted-foreground mt-2">تواصل مع الإدارة للحصول على رابط تسجيل صحيح.</p>
          <Link to="/auth" className="mt-4 inline-block text-primary hover:underline">تسجيل الدخول</Link>
        </div>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = normalizePhone(phone);
    if (!fullName.trim()) return toast.error("أدخل الاسم");
    if (p.length < 7) return toast.error("رقم هاتف غير صالح");
    if (password.length < 6) return toast.error("كلمة المرور 6 أحرف على الأقل");

    setBusy(true);
    // REQ-SEC-PASS-001 — التحقق الخادمي من عدم تكرار كلمة المرور قبل إنشاء الحساب.
    try {
      await claimPasswordFingerprint({ data: { password, subject: p } });
    } catch (err: any) {
      setBusy(false);
      const msg = String(err?.message ?? "");
      return toast.error(msg.includes("PASSWORD_REUSED") ? PASSWORD_REUSED_MESSAGE : "تعذّر التحقق من كلمة المرور");
    }
    const { error } = await supabase.auth.signUp({
      email: phoneToEmail(p),
      password,
      options: {
        data: { full_name: fullName.trim(), shop_name: shopName.trim() || null, phone: p, tier },
        emailRedirectTo: `${window.location.origin}/shop`,
      },
    });
    setBusy(false);
    if (error) {
      if (error.message.toLowerCase().includes("registered")) return toast.error("رقم الهاتف مسجل سابقاً");
      return toast.error(error.message);
    }
    toast.success("تم إنشاء الحساب");
    nav({ to: "/shop", replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-secondary to-background" dir="rtl">
      <div className="bg-hero-gradient text-primary-foreground py-12 px-6 shadow-soft">
        <div className="max-w-md mx-auto text-center">
          <h1 className="text-2xl font-extrabold">إنشاء حساب جديد</h1>
          <p className="mt-2 text-sm opacity-90">بوابة العامري لتجارة المواد الغذائية</p>
        </div>

      </div>
      <div className="flex-1 flex items-start justify-center px-4 -mt-6">
        <div className="w-full max-w-md bg-card rounded-2xl shadow-card p-6 border">
          <form onSubmit={submit} className="space-y-4">
            <Field label="الاسم الكامل" value={fullName} onChange={setFullName} />
            <Field label="اسم المحل (اختياري)" value={shopName} onChange={setShopName} />
            <Field label="رقم الهاتف" value={phone} onChange={setPhone} type="tel" dir="ltr" placeholder="704229518" />
            <Field label="كلمة المرور" value={password} onChange={setPassword} type="password" />
            <button disabled={busy} className="w-full h-11 rounded-lg bg-primary text-primary-foreground font-semibold hover:bg-primary/90 disabled:opacity-60">
              {busy ? "..." : "إنشاء الحساب"}
            </button>
          </form>
          <div className="mt-4 text-sm text-muted-foreground text-center">
            لديك حساب؟ <Link to="/auth" className="text-primary font-semibold hover:underline">تسجيل الدخول</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, type = "text", dir, placeholder }: {
  label: string; value: string; onChange: (v: string) => void; type?: string; dir?: string; placeholder?: string;
}) {
  return (
    <div>
      <label className="text-sm font-medium">{label}</label>
      <input
        type={type} dir={dir as any} placeholder={placeholder}
        value={value} onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full h-11 rounded-lg border border-input bg-background px-3 focus:outline-none focus:ring-2 focus:ring-ring"
      />
    </div>
  );
}
