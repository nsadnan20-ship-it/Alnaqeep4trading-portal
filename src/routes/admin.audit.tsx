import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Shield } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/admin/audit")({
  component: AdminAudit,
});

const ACTION_LABEL: Record<string, string> = {
  create: "إنشاء", update: "تعديل", delete: "حذف",
  status_change: "تغيير حالة", approve: "موافقة", suspend: "تجميد",
  activate: "تفعيل", role_change: "تغيير صلاحية", tier_change: "تغيير فئة",
  bulk_import: "استيراد جماعي", notification: "إشعار",
};
const ENTITY_LABEL: Record<string, string> = {
  product: "منتج", price: "سعر", category: "تصنيف", order: "طلب",
  customer: "عميل", user_role: "صلاحية مستخدم", settings: "إعدادات", notification: "إشعار",
};

function diffFields(oldV: any, newV: any): { field: string; from: any; to: any }[] {
  const out: { field: string; from: any; to: any }[] = [];
  if (!oldV || !newV) return out;
  const keys = new Set([...Object.keys(oldV), ...Object.keys(newV)]);
  const ignore = new Set(["updated_at", "created_at", "id"]);
  for (const k of keys) {
    if (ignore.has(k)) continue;
    if (JSON.stringify(oldV[k]) !== JSON.stringify(newV[k])) {
      out.push({ field: k, from: oldV[k], to: newV[k] });
    }
  }
  return out;
}

function AdminAudit() {
  const [entityFilter, setEntityFilter] = useState("all");
  const [actionFilter, setActionFilter] = useState("all");

  const { data: logs } = useQuery({
    queryKey: ["audit-logs", entityFilter, actionFilter],
    queryFn: async () => {
      let q = supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(300);
      if (entityFilter !== "all") q = q.eq("entity", entityFilter);
      if (actionFilter !== "all") q = q.eq("action", actionFilter);
      return (await q).data ?? [];
    },
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-xl font-bold flex items-center gap-2"><Shield className="w-5 h-5 text-primary" /> سجل العمليات</h2>
        <div className="flex items-center gap-2">
          <select value={entityFilter} onChange={(e) => setEntityFilter(e.target.value)} className="border rounded-md px-3 h-9 text-sm bg-background">
            <option value="all">كل الأنواع</option>
            {Object.entries(ENTITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="border rounded-md px-3 h-9 text-sm bg-background">
            <option value="all">كل العمليات</option>
            {Object.entries(ACTION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">آخر 300 عملية. اضغط على السجل لعرض التغييرات التفصيلية.</p>
      <div className="bg-card border rounded-2xl divide-y overflow-hidden">
        {(logs ?? []).map((l: any) => {
          const diffs = diffFields(l.old_value, l.new_value);
          return (
            <details key={l.id} className="p-3 text-sm">
              <summary className="cursor-pointer flex items-center justify-between flex-wrap gap-2">
                <div className="font-semibold">
                  {l.actor_name || "—"} <span className="text-muted-foreground font-normal">قام بـ</span> {ACTION_LABEL[l.action] || l.action} <span className="text-muted-foreground font-normal">على</span> {ENTITY_LABEL[l.entity] || l.entity}
                </div>
                <div className="text-xs text-muted-foreground">{new Date(l.created_at).toLocaleString("ar")}</div>
              </summary>
              {diffs.length > 0 && (
                <div className="mt-2 bg-muted rounded p-2 text-xs space-y-1">
                  {diffs.map((d) => (
                    <div key={d.field} className="flex flex-wrap gap-2 items-baseline">
                      <span className="font-semibold">{d.field}:</span>
                      <span className="text-destructive line-through">{JSON.stringify(d.from)}</span>
                      <span>→</span>
                      <span className="text-primary font-semibold">{JSON.stringify(d.to)}</span>
                    </div>
                  ))}
                </div>
              )}
              {diffs.length === 0 && l.meta && Object.keys(l.meta).length > 0 && (
                <div className="mt-1 text-xs text-muted-foreground bg-muted rounded p-2 font-mono" dir="ltr">
                  {JSON.stringify(l.meta, null, 0)}
                </div>
              )}
            </details>
          );
        })}
        {!logs?.length && <div className="p-8 text-center text-muted-foreground text-sm">لا توجد عمليات مسجلة</div>}
      </div>
    </div>
  );
}
