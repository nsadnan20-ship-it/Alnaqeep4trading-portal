import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { devicesRepo } from "@/lib/data";
import { useState } from "react";
import { toast } from "sonner";
import { usePermissions } from "@/hooks/use-permissions";
import { Smartphone, Check, X, Unlink, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/admin/devices")({
  head: () => ({ meta: [{ title: "أجهزة العملاء | بوابة العامري" }] }),
  component: AdminDevices,
});

function AdminDevices() {
  const qc = useQueryClient();
  const { can } = usePermissions();
  const allowed = can("devices.manage");
  const [busy, setBusy] = useState<string | null>(null);

  const { data: requests } = useQuery({
    queryKey: ["device-requests"],
    refetchInterval: 30000,
    queryFn: async () => {
      const { data } = await supabase
        .from("device_change_requests" as any)
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      const rows = (data as any[]) ?? [];
      const ids = [...new Set(rows.map((r) => r.user_id))];
      if (!ids.length) return rows;
      const { data: profs } = await supabase.from("profiles").select("id,full_name,shop_name,phone").in("id", ids);
      const map = new Map((profs ?? []).map((p: any) => [p.id, p]));
      return rows.map((r) => ({ ...r, profile: map.get(r.user_id) }));
    },
  });

  const { data: devices } = useQuery({
    queryKey: ["bound-devices"],
    queryFn: () => devicesRepo.listBoundWithProfiles(300),
  });

  const decide = async (id: string, approve: boolean) => {
    let reason: string | null = null;
    if (!approve) {
      reason = window.prompt("سبب الرفض (اختياري):") ?? null;
    }
    setBusy(id);
    const { error } = await supabase.rpc("decide_device_request" as any, {
      _request_id: id, _approve: approve, _reason: reason,
    } as any);
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success(approve ? "تم اعتماد الجهاز الجديد" : "تم رفض الطلب");
    qc.invalidateQueries({ queryKey: ["device-requests"] });
    qc.invalidateQueries({ queryKey: ["bound-devices"] });
  };

  const unbind = async (userId: string) => {
    if (!window.confirm("سيتم فك ارتباط الجهاز الحالي — سيرتبط الحساب بأول جهاز يسجل الدخول منه. متابعة؟")) return;
    setBusy(userId);
    const { error } = await supabase.rpc("unbind_user_device" as any, { _user_id: userId } as any);
    setBusy(null);
    if (error) return toast.error(error.message);
    toast.success("تم فك الارتباط");
    qc.invalidateQueries({ queryKey: ["bound-devices"] });
  };

  if (!allowed) {
    return <div className="text-center py-16 text-muted-foreground">لا تملك صلاحية إدارة الأجهزة</div>;
  }

  const pending = (requests ?? []).filter((r: any) => r.status === "pending");
  const history = (requests ?? []).filter((r: any) => r.status !== "pending");

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-primary" /> أجهزة العملاء
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          كل حساب عميل مرتبط بجهاز واحد فقط. أي محاولة دخول من جهاز آخر تُمنع وتظهر هنا كطلب تغيير جهاز.
        </p>
      </div>

      <section className="bg-card border rounded-2xl overflow-hidden">
        <div className="p-4 border-b font-bold flex items-center justify-between">
          <span>طلبات تغيير الجهاز</span>
          <span className="text-xs bg-primary/10 text-primary rounded-full px-2 py-0.5 font-bold">{pending.length}</span>
        </div>
        {pending.length === 0 ? (
          <div className="p-4 text-sm text-muted-foreground">لا توجد طلبات معلّقة</div>
        ) : (
          <div className="divide-y">
            {pending.map((r: any) => (
              <div key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold">{r.profile?.full_name ?? "عميل"} {r.profile?.shop_name ? `— ${r.profile.shop_name}` : ""}</div>
                  <div className="text-xs text-muted-foreground" dir="ltr">{r.profile?.phone}</div>
                  <div className="text-xs mt-1 flex items-center gap-1"><Smartphone className="w-3.5 h-3.5" /> {r.device_label || "جهاز غير معروف"}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">{new Date(r.created_at).toLocaleString("ar")}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button disabled={busy === r.id} onClick={() => decide(r.id, true)}
                    className="h-9 px-3 rounded-lg bg-primary text-primary-foreground text-sm font-bold flex items-center gap-1 disabled:opacity-60">
                    <Check className="w-4 h-4" /> اعتماد
                  </button>
                  <button disabled={busy === r.id} onClick={() => decide(r.id, false)}
                    className="h-9 px-3 rounded-lg border border-destructive text-destructive text-sm font-bold flex items-center gap-1 disabled:opacity-60">
                    <X className="w-4 h-4" /> رفض
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="bg-card border rounded-2xl overflow-hidden">
        <div className="p-4 border-b font-bold">الأجهزة المعتمدة</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs">
              <tr>
                <th className="p-2 text-right">العميل</th>
                <th className="p-2 text-right">الجهاز</th>
                <th className="p-2 text-right">آخر ظهور</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(devices ?? []).map((d: any) => (
                <tr key={d.id}>
                  <td className="p-2">
                    <div className="font-semibold">{d.profile?.full_name ?? "عميل"}</div>
                    <div className="text-xs text-muted-foreground" dir="ltr">{d.profile?.phone}</div>
                  </td>
                  <td className="p-2">{d.device_label || "—"}</td>
                  <td className="p-2 text-xs text-muted-foreground">{new Date(d.last_seen_at).toLocaleString("ar")}</td>
                  <td className="p-2 text-left">
                    <button disabled={busy === d.user_id} onClick={() => unbind(d.user_id)}
                      className="h-8 px-2 rounded-lg border text-xs font-bold flex items-center gap-1 disabled:opacity-60">
                      <Unlink className="w-3.5 h-3.5" /> فك الارتباط
                    </button>
                  </td>
                </tr>
              ))}
              {(devices ?? []).length === 0 && (
                <tr><td colSpan={4} className="p-4 text-center text-muted-foreground">لا توجد أجهزة مرتبطة بعد</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-card border rounded-2xl overflow-hidden">
        <div className="p-4 border-b font-bold">سجل القرارات</div>
        {history.length === 0 ? (
          <div className="p-4 text-sm text-muted-foreground">لا يوجد سجل بعد</div>
        ) : (
          <div className="divide-y">
            {history.slice(0, 50).map((r: any) => (
              <div key={r.id} className="p-3 text-sm flex items-center justify-between gap-3">
                <div>
                  <span className="font-semibold">{r.profile?.full_name ?? "عميل"}</span>
                  <span className="text-xs text-muted-foreground mr-2">{r.device_label}</span>
                  {r.decision_reason && <div className="text-xs text-muted-foreground">السبب: {r.decision_reason}</div>}
                </div>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${r.status === "approved" ? "bg-emerald-100 text-emerald-800" : "bg-destructive/10 text-destructive"}`}>
                  {r.status === "approved" ? "معتمد" : "مرفوض"}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
