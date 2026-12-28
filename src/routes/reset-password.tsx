import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { normalizePhone } from "@/lib/tiers";
import { toast } from "sonner";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [{ title: "استعادة كلمة المرور | بوابة العامري" }] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = normalizePhone(phone);
    if (p.length < 7) return toast.error("رقم هاتف غير صالح");
    setBusy(true);
    const { error } = await (supabase as any).from("password_reset_requests").insert({ phone: p });
    setBusy(false);
    if (error) return toast.error(error.message);
    setSent(true);
    toast.success("تم إرسال الطلب");
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-secondary to-background" dir="rtl">
      <div className="bg-hero-gradient text-primary-foreground py-14 px-6 shadow-soft">
        <div className="max-w-md mx-auto text-center">
          <h1 className="text-2xl font-extrabold">استعادة كلمة المرور</h1>
        </div>
      </div>
      <div className="flex-1 flex items-start justify-center px-4 -mt-8">
        <div className="w-full max-w-md bg-card rounded-2xl shadow-card p-6 border">
          {sent ? (
            <div className="text-center space-y-3">
              <div className="text-lg font-bold">تم استلام طلبك</div>
              <p className="text-sm text-muted-foreground">ستقوم إدارة المتجر بالتواصل معك عبر رقم هاتفك لتفعيل كلمة مرور جديدة.</p>
              <Link to="/auth" className="inline-block w-full h-11 leading-[2.75rem] rounded-lg bg-primary text-primary-foreground font-semibold">
                العودة لتسجيل الدخول
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <label className="text-sm font-medium">رقم الهاتف المسجل</label>
                <input
                  type="tel" inputMode="tel" dir="ltr"
                  value={phone} onChange={(e) => setPhone(e.target.value)}
                  placeholder="أدخل رقم الهاتف"
                  className="mt-1 w-full h-11 rounded-lg border border-input bg-background px-3 focus:outline-none focus:ring-2 focus:ring-ring text-right"
                />
                <p className="text-xs text-muted-foreground mt-2">
                  أدخل رقم هاتفك المسجل وستتواصل معك الإدارة لإعادة تعيين كلمة المرور.
                </p>
              </div>
              <button disabled={busy} className="w-full h-11 rounded-lg bg-primary text-primary-foreground font-semibold disabled:opacity-60">
                {busy ? "..." : "إرسال طلب الاستعادة"}
              </button>
              <Link to="/auth" className="block text-center text-sm text-muted-foreground hover:text-primary">العودة لتسجيل الدخول</Link>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
