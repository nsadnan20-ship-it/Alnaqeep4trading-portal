import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Bell, CheckCircle2, Sparkles } from "lucide-react";

export const Route = createFileRoute("/admin/ai/alerts")({
  component: AiAlerts,
});

function AiAlerts() {
  const qc = useQueryClient();

  const { data: alerts } = useQuery({
    queryKey: ["ai-alerts"],
    queryFn: async () => (await supabase.from("ai_alerts").select("*").order("created_at", { ascending: false }).limit(100)).data ?? [],
  });

  const generate = useMutation({
    mutationFn: async () => {
      // Generate low-stock alerts from current snapshots
      const { data: low } = await supabase.rpc("ai_low_stock", { _days_cover: 14 });
      if (!low || !low.length) return 0;
      const rows = low.slice(0, 50).map((r: any) => ({
        type: "low_stock",
        severity: (r.days_left ?? 0) < 5 ? "critical" : "warning",
        title: `مخزون منخفض: ${r.sku}`,
        body: `الرصيد ${Number(r.current_qty).toFixed(0)} — متوسط يومي ${Number(r.avg_daily).toFixed(1)} — أيام متبقية ${Number(r.days_left).toFixed(1)}`,
        meta: r,
      }));
      const { error } = await supabase.from("ai_alerts").insert(rows);
      if (error) throw error;
      return rows.length;
    },
    onSuccess: (n) => { toast.success(`تم توليد ${n} تنبيه`); qc.invalidateQueries({ queryKey: ["ai-alerts"] }); },
    onError: (e: any) => toast.error(e.message ?? "فشل التوليد"),
  });

  const resolve = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("ai_alerts").update({ resolved_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ai-alerts"] }),
  });

  return (
    <div className="space-y-3">
      <div className="flex justify-between items-center">
        <div className="font-bold flex items-center gap-2"><Bell className="w-4 h-4" /> التنبيهات الذكية</div>
        <button onClick={() => generate.mutate()} disabled={generate.isPending} className="bg-primary text-primary-foreground px-3 py-1.5 rounded-lg text-sm font-bold flex items-center gap-1 disabled:opacity-50">
          <Sparkles className="w-4 h-4" /> {generate.isPending ? "..." : "توليد من البيانات الحالية"}
        </button>
      </div>
      <div className="space-y-2">
        {(alerts ?? []).map((a: any) => (
          <div key={a.id} className={`rounded-xl border p-3 bg-white ${a.resolved_at ? "opacity-60" : ""}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-semibold text-sm flex items-center gap-2">
                  <span className={`inline-block w-2 h-2 rounded-full ${a.severity === "critical" ? "bg-red-500" : a.severity === "warning" ? "bg-amber-500" : "bg-sky-500"}`} />
                  {a.title}
                </div>
                <div className="text-xs text-muted-foreground mt-1">{a.body}</div>
                <div className="text-[10px] text-muted-foreground mt-1">{new Date(a.created_at).toLocaleString("ar-YE")}</div>
              </div>
              {!a.resolved_at && (
                <button onClick={() => resolve.mutate(a.id)} className="text-emerald-700 hover:bg-emerald-50 p-2 rounded" title="تم التعامل">
                  <CheckCircle2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ))}
        {!alerts?.length && <div className="p-6 text-center text-sm text-muted-foreground rounded-xl border bg-white">لا توجد تنبيهات</div>}
      </div>
    </div>
  );
}
