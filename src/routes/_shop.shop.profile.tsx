import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { useSignOutFlow } from "@/hooks/use-sign-out";
import { ConfirmExitDialog } from "@/components/ux/ConfirmExitDialog";

import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";
import { toast } from "sonner";
import { claimPasswordFingerprint, PASSWORD_REUSED_MESSAGE } from "@/lib/password-uniqueness.functions";
import { LogOut, KeyRound, User as UserIcon, Store, Phone } from "lucide-react";

export const Route = createFileRoute("/_shop/shop/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  const { profile } = useAuth();
  const { confirmState, requestSignOut } = useSignOutFlow();
  const [newPass, setNewPass] = useState("");
  const [busy, setBusy] = useState(false);

  if (!profile) return null;

  const changePassword = async () => {
    if (newPass.length < 6) return toast.error("كلمة المرور 6 أحرف على الأقل");
    setBusy(true);
    // REQ-SEC-PASS-001 — منع إعادة استخدام كلمة مرور مستعملة من أي مستخدم آخر.
    try {
      await claimPasswordFingerprint({ data: { password: newPass, subject: profile.id } });
    } catch (err: any) {
      setBusy(false);
      const msg = String(err?.message ?? "");
      return toast.error(msg.includes("PASSWORD_REUSED") ? PASSWORD_REUSED_MESSAGE : "تعذّر التحقق من كلمة المرور");
    }
    const { error } = await supabase.auth.updateUser({ password: newPass });
    setBusy(false);
    if (error) return toast.error(error.message);
    setNewPass("");
    toast.success("تم تحديث كلمة المرور");
  };

  return (
    <div className="space-y-4">
      <div className="bg-hero-gradient text-primary-foreground rounded-2xl p-5 shadow-soft">
        <h2 className="text-xl font-extrabold">{profile.full_name}</h2>
        {profile.shop_name && <p className="mt-1 text-sm opacity-90">{profile.shop_name}</p>}
      </div>


      <div className="bg-card border rounded-2xl divide-y">
        <Row icon={<UserIcon className="w-4 h-4" />} label="الاسم" value={profile.full_name} />
        <Row icon={<Store className="w-4 h-4" />} label="اسم المحل" value={profile.shop_name || "-"} />
        <Row icon={<Phone className="w-4 h-4" />} label="الهاتف" value={profile.phone} dir="ltr" />
      </div>

      <div className="bg-card border rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2 font-bold"><KeyRound className="w-4 h-4 text-primary" /> تغيير كلمة المرور</div>
        <input type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="كلمة مرور جديدة" className="w-full h-11 rounded-lg border bg-background px-3 focus:outline-none focus:ring-2 focus:ring-ring" />
        <button disabled={busy} onClick={changePassword} className="w-full h-10 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 disabled:opacity-60">{busy ? "..." : "تحديث"}</button>
      </div>

      <ConfirmExitDialog state={confirmState} />

      <button onClick={requestSignOut} className="w-full h-11 border border-destructive text-destructive rounded-xl font-semibold hover:bg-destructive/10 flex items-center justify-center gap-2">
        <LogOut className="w-4 h-4" /> تسجيل الخروج
      </button>
    </div>
  );
}

function Row({ icon, label, value, dir }: { icon: React.ReactNode; label: string; value: string; dir?: string }) {
  return (
    <div className="p-4 flex items-center justify-between">
      <div className="flex items-center gap-2 text-muted-foreground text-sm">{icon}{label}</div>
      <div className="font-semibold" dir={dir as any}>{value}</div>
    </div>
  );
}
