import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { bootstrapFirstAdmin } from "@/lib/admin-bootstrap.functions";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/bootstrap-admin")({
  head: () => ({ meta: [{ title: "تفعيل حساب المدير" }] }),
  component: BootstrapAdmin,
});

function BootstrapAdmin() {
  const { user, loading, refreshProfile } = useAuth();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const fn = useServerFn(bootstrapFirstAdmin);

  const run = async () => {
    setBusy(true);
    try {
      const res: any = await fn({ data: undefined } as any);
      if (res?.promoted) {
        toast.success("تم منحك صلاحية المدير");
        await refreshProfile();
        nav({ to: "/admin", replace: true });
      } else {
        toast.error("يوجد مدير مسبقاً — لا يمكن الترقية");
      }
    } catch (e: any) {
      toast.error(e?.message ?? "فشل");
    } finally { setBusy(false); }
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">جارٍ التحميل...</div>;
  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" dir="rtl">
        <div className="text-center">
          <p>يجب تسجيل الدخول أولاً</p>
          <Link to="/auth" className="text-primary hover:underline">تسجيل الدخول</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-gradient-to-b from-secondary to-background" dir="rtl">
      <div className="max-w-md w-full bg-card border rounded-2xl p-6 shadow-card text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-full bg-primary/10 flex items-center justify-center">
          <ShieldCheck className="w-7 h-7 text-primary" />
        </div>
        <h1 className="text-xl font-bold">تفعيل أول حساب مدير</h1>
        <p className="text-sm text-muted-foreground">
          هذه الصفحة تعمل مرة واحدة فقط. عند الضغط على الزر أدناه سيتم منح حسابك صلاحية إدارة كاملة إذا لم يكن هناك مدير مسبقاً.
        </p>
        <button disabled={busy} onClick={run} className="w-full h-11 rounded-lg bg-primary text-primary-foreground font-semibold hover:bg-primary/90 disabled:opacity-60">
          {busy ? "..." : "منحي صلاحية المدير"}
        </button>
        <Link to="/shop" className="text-sm text-muted-foreground hover:text-foreground inline-block">تخطي</Link>
      </div>
    </div>
  );
}
