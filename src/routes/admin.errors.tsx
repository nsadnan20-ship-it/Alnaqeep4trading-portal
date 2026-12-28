import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AlertTriangle, CheckCircle2, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/errors")({
  head: () => ({ meta: [{ title: "سجل الأخطاء | لوحة التحكم" }] }),
  component: AdminErrors,
});

type ErrorRow = {
  id: string;
  level: string;
  source: string;
  message: string;
  stack: string | null;
  url: string | null;
  user_agent: string | null;
  meta: any;
  resolved: boolean;
  created_at: string;
  user_id: string | null;
};

function AdminErrors() {
  const qc = useQueryClient();
  const [showResolved, setShowResolved] = useState(false);
  const [levelFilter, setLevelFilter] = useState<string>("all");

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["error-logs", showResolved, levelFilter],
    queryFn: async () => {
      let q = supabase.from("error_logs").select("*").order("created_at", { ascending: false }).limit(300);
      if (!showResolved) q = q.eq("resolved", false);
      if (levelFilter !== "all") q = q.eq("level", levelFilter);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as ErrorRow[];
    },
  });

  const toggleResolved = async (id: string, val: boolean) => {
    const { error } = await supabase.from("error_logs").update({ resolved: val }).eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success(val ? "تم إغلاق الخطأ" : "تم إعادة فتح الخطأ"); qc.invalidateQueries({ queryKey: ["error-logs"] }); }
  };

  const deleteRow = async (id: string) => {
    if (!confirm("حذف هذا السجل نهائياً؟")) return;
    const { error } = await supabase.from("error_logs").delete().eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success("تم الحذف"); qc.invalidateQueries({ queryKey: ["error-logs"] }); }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-destructive" /> سجل الأخطاء
        </h2>
        <div className="flex items-center gap-2 flex-wrap">
          <select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)} className="border rounded-md px-3 h-9 text-sm bg-background">
            <option value="all">كل المستويات</option>
            <option value="error">أخطاء</option>
            <option value="warning">تحذيرات</option>
            <option value="info">معلومات</option>
          </select>
          <label className="flex items-center gap-1 text-sm">
            <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} />
            عرض المُغلقة
          </label>
          <button onClick={() => refetch()} className="h-9 px-3 rounded-md border hover:bg-muted flex items-center gap-1 text-sm">
            <RefreshCw className="w-4 h-4" /> تحديث
          </button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">آخر 300 خطأ. يُسجَّل تلقائياً كل خطأ في التطبيق مع رابط الصفحة والمستخدم.</p>

      <div className="bg-card border rounded-2xl divide-y overflow-hidden">
        {isLoading && <div className="p-8 text-center text-muted-foreground text-sm">جارٍ التحميل...</div>}
        {!isLoading && data?.length === 0 && (
          <div className="p-8 text-center text-muted-foreground text-sm flex flex-col items-center gap-2">
            <CheckCircle2 className="w-8 h-8 text-primary" />
            لا توجد أخطاء {!showResolved && "مفتوحة"}
          </div>
        )}
        {(data ?? []).map((e) => (
          <details key={e.id} className="p-3 text-sm group">
            <summary className="cursor-pointer flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  e.level === "error" ? "bg-destructive text-destructive-foreground"
                  : e.level === "warning" ? "bg-yellow-500 text-white"
                  : "bg-blue-500 text-white"
                }`}>{e.level}</span>
                <span className="text-xs text-muted-foreground shrink-0">{e.source}</span>
                <span className="font-semibold truncate">{e.message}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-muted-foreground">{new Date(e.created_at).toLocaleString("ar")}</span>
                {e.resolved && <span className="text-[10px] bg-green-100 text-green-800 rounded-full px-2 py-0.5">مُغلق</span>}
              </div>
            </summary>
            <div className="mt-2 space-y-2 bg-muted rounded p-2 text-xs">
              {e.url && <div><span className="font-semibold">الرابط:</span> <span dir="ltr">{e.url}</span></div>}
              {e.user_agent && <div className="truncate"><span className="font-semibold">المتصفح:</span> <span dir="ltr">{e.user_agent}</span></div>}
              {e.stack && (
                <div>
                  <div className="font-semibold mb-1">تتبع المكدس:</div>
                  <pre className="font-mono text-[10px] overflow-x-auto whitespace-pre-wrap" dir="ltr">{e.stack}</pre>
                </div>
              )}
              {e.meta && Object.keys(e.meta).length > 0 && (
                <div>
                  <div className="font-semibold mb-1">بيانات إضافية:</div>
                  <pre className="font-mono text-[10px]" dir="ltr">{JSON.stringify(e.meta, null, 2)}</pre>
                </div>
              )}
              <div className="flex items-center gap-2 pt-2">
                <button onClick={() => toggleResolved(e.id, !e.resolved)} className="text-xs h-8 px-3 rounded-md bg-primary text-primary-foreground hover:opacity-90">
                  {e.resolved ? "إعادة فتح" : "وضع كمُغلق"}
                </button>
                <button onClick={() => deleteRow(e.id)} className="text-xs h-8 px-3 rounded-md border hover:bg-destructive hover:text-destructive-foreground flex items-center gap-1">
                  <Trash2 className="w-3 h-3" /> حذف
                </button>
              </div>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
