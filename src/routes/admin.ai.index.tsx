import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { refreshAiSnapshots } from "@/lib/ai/ops-sync";
import { Brain, Package, TrendingDown, Bell, ListChecks, Sparkles, RefreshCw } from "lucide-react";

export const Route = createFileRoute("/admin/ai/")({
  component: AiDashboard,
});

const nfInt = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 });
const nfMoney = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const dtFmt = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" });

function AiDashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ["ai-dash"],
    queryFn: async () => {
      const [
        { count: batches },
        { count: alerts },
        { count: openTasks },
        { data: lowStock },
        { data: topSummary },
        { data: allBatches },
        { data: productsSnap },
        { count: productsN },
        { count: stockN },
        { count: salesN },
        { count: purchasesN },
        { count: movementsN },
        { count: customersN },
      ] = await Promise.all([
        supabase.from("ai_sync_batches").select("id", { count: "exact", head: true }),
        supabase.from("ai_alerts").select("id", { count: "exact", head: true }).is("resolved_at", null),
        supabase.from("ai_tasks").select("id", { count: "exact", head: true }).in("status", ["pending", "in_progress"]),
        supabase.rpc("ai_low_stock", { _days_cover: 14 }),
        supabase.rpc("ai_sales_summary", { _months: 6 }),
        supabase.from("ai_sync_batches").select("*").order("created_at", { ascending: false }).limit(50),
        supabase.from("ai_products_snapshot").select("sku,name").order("created_at", { ascending: false }).limit(2000),
        supabase.from("ai_products_snapshot").select("id", { count: "exact", head: true }),
        supabase.from("ai_stock_snapshot").select("id", { count: "exact", head: true }),
        supabase.from("ai_sales_snapshot").select("id", { count: "exact", head: true }),
        supabase.from("ai_purchases_snapshot").select("id", { count: "exact", head: true }),
        supabase.from("ai_stock_movements_snapshot").select("id", { count: "exact", head: true }),
        supabase.from("ai_customers_snapshot").select("id", { count: "exact", head: true }),
      ]);
      const nameBySku = new Map<string, string>();
      (productsSnap ?? []).forEach((p: any) => { if (p.sku && !nameBySku.has(p.sku)) nameBySku.set(p.sku, p.name ?? ""); });
      const bySource: Record<string, { count: number; rows: number; last: string | null }> = {};
      for (const b of (allBatches ?? []) as any[]) {
        const k = b.source_kind || "manual";
        if (!bySource[k]) bySource[k] = { count: 0, rows: 0, last: null };
        bySource[k].count++;
        bySource[k].rows += Number(b.rows_count || 0);
        if (!bySource[k].last || b.created_at > bySource[k].last!) bySource[k].last = b.created_at;
      }
      return {
        batches: batches ?? 0,
        alerts: alerts ?? 0,
        openTasks: openTasks ?? 0,
        lowStockCount: (lowStock ?? []).length,
        topSellers: (topSummary ?? []).slice(0, 8).map((r: any) => ({ ...r, name: nameBySku.get(r.sku) || "" })),
        lastBatch: (allBatches ?? [])[0] ?? null,
        bySource,
        totals: {
          products: productsN ?? 0, stock: stockN ?? 0, sales: salesN ?? 0,
          purchases: purchasesN ?? 0, movements: movementsN ?? 0, customers: customersN ?? 0,
        },
      };
    },
  });

  const totalRows = data ? Object.values(data.totals).reduce((a, b) => a + b, 0) : 0;
  const isEmpty = !isLoading && totalRows === 0;

  const primarySource = (() => {
    if (!data) return null;
    const entries = Object.entries(data.bySource).sort((a, b) => b[1].rows - a[1].rows);
    return entries[0]?.[0] ?? null;
  })();

  const sourceLabel = (k: string | null) =>
    k === "internal" ? "الحركة التشغيلية" : k === "onyx" ? "Onyx Pro" : k === "demo" ? "بيانات تجريبية" : k === "manual" ? "استيراد يدوي" : "—";
  const sourceColor = (k: string | null) =>
    k === "internal" ? "bg-primary/10 text-primary border-primary/30"
    : k === "onyx" ? "bg-emerald-100 text-emerald-800 border-emerald-300"
    : k === "demo" ? "bg-amber-100 text-amber-800 border-amber-300"
    : k === "manual" ? "bg-slate-100 text-slate-700 border-slate-300"
    : "bg-muted text-muted-foreground";

  const qc = useQueryClient();
  const [syncing, setSyncing] = useState(false);
  const runSync = async () => {
    if (syncing) return;
    setSyncing(true);
    await refreshAiSnapshots();
    await qc.invalidateQueries();
    setSyncing(false);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl p-4 bg-gradient-to-l from-indigo-50 via-purple-50 to-fuchsia-50 border">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div className="flex items-center gap-2 text-indigo-800 font-bold min-w-0">
            <Sparkles className="w-5 h-5 shrink-0" />
            <span className="min-w-0">تحليل مباشر من الحركة التشغيلية للنظام — الطلبات والمخزون والأسعار والعملاء</span>
          </div>
          <button
            type="button"
            onClick={runSync}
            disabled={syncing}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-full border bg-white px-3 h-9 text-xs font-bold hover:bg-muted disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "جارٍ التحديث..." : "تحديث التحليلات الآن"}
          </button>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          طبقة تحليلية مشتقة تُحدَّث تلقائيًا كل ١٥ دقيقة وعند فتح المنصة — تحليل آخر 6 أشهر. مزامنة أونكس برو مستقلة تمامًا.
        </p>
      </div>


      {/* Source indicator */}
      <div className="rounded-xl border bg-white p-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="text-sm font-bold">مصدر البيانات الحالي:</div>
            <span className={`text-sm px-3 py-1 rounded-full border font-semibold ${sourceColor(primarySource)}`}>
              {isEmpty ? "لا توجد بيانات" : sourceLabel(primarySource)}
            </span>
          </div>
          {data?.lastBatch && (
            <div className="text-xs text-muted-foreground">
              آخر استيراد: {dtFmt.format(new Date(data.lastBatch.created_at))}
            </div>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 md:grid-cols-6 gap-2 text-xs">
          {data && [
            ["منتجات", data.totals.products],
            ["مخزون", data.totals.stock],
            ["مبيعات", data.totals.sales],
            ["مشتريات", data.totals.purchases],
            ["حركات", data.totals.movements],
            ["عملاء", data.totals.customers],
          ].map(([lbl, n]) => (
            <div key={lbl as string} className="border rounded p-2 bg-muted/30">
              <div className="text-muted-foreground">{lbl as string}</div>
              <div className="font-bold tabular-nums">{nfInt.format(Number(n))}</div>
            </div>
          ))}
        </div>
      </div>

      {isEmpty ? (
        <div className="rounded-2xl border-2 border-dashed p-10 text-center bg-white">
          <Package className="w-14 h-14 mx-auto text-muted-foreground mb-3" />
          <div className="text-lg font-bold mb-1">لا توجد بيانات مستوردة بعد</div>
          <p className="text-sm text-muted-foreground mb-4">
            جميع جداول <code className="text-xs">ai_*</code> فارغة. ابدأ باستيراد ملفات Onyx Pro لتفعيل التقارير والتوصيات والمساعد الذكي.
          </p>
          <Link to="/admin/ai/sync" className="inline-flex bg-primary text-primary-foreground px-5 py-2.5 rounded-lg text-sm font-bold">
            استيراد من Onyx Pro
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label="دفعات المزامنة" value={data?.batches ?? 0} icon={<Brain className="w-5 h-5" />} />
            <Stat label="تنبيهات نشطة" value={data?.alerts ?? 0} icon={<Bell className="w-5 h-5" />} />
            <Stat label="مهام مفتوحة" value={data?.openTasks ?? 0} icon={<ListChecks className="w-5 h-5" />} />
            <Stat label="أصناف قريبة النفاد" value={data?.lowStockCount ?? 0} icon={<TrendingDown className="w-5 h-5" />} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-1">
              {data?.lastBatch && (
                <div className="rounded-xl border p-4 bg-white h-full">
                  <div className="font-bold text-sm mb-2">آخر مزامنة</div>
                  <div className="text-sm">{data.lastBatch.data_type}</div>
                  <div className="text-xs text-muted-foreground mt-1">{dtFmt.format(new Date(data.lastBatch.created_at))}</div>
                  <div className="text-xs text-muted-foreground mt-1">عدد الصفوف: {nfInt.format(data.lastBatch.rows_count ?? 0)}</div>
                  <div className="text-xs mt-2">
                    <span className={`px-2 py-0.5 rounded-full border ${sourceColor((data.lastBatch as any).source_kind)}`}>
                      {sourceLabel((data.lastBatch as any).source_kind)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-2">
              <div className="rounded-xl border bg-white overflow-hidden">
                <div className="p-3 border-b font-bold text-sm">الأعلى مبيعاً (آخر 6 أشهر)</div>
                {data?.topSellers?.length ? (
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-xs">
                      <tr>
                        <th className="p-2 text-right font-semibold">الصنف</th>
                        <th className="p-2 text-right font-semibold w-28">الكمية</th>
                        <th className="p-2 text-right font-semibold w-32">الإيراد</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topSellers.map((r: any) => (
                        <tr key={r.sku} className="border-t">
                          <td className="p-2">
                            <div className="font-medium truncate">{r.name || r.sku}</div>
                            {r.name && <div className="text-xs text-muted-foreground" dir="ltr">{r.sku}</div>}
                          </td>
                          <td className="p-2 tabular-nums">{nfInt.format(Number(r.total_qty))}</td>
                          <td className="p-2 tabular-nums">{nfMoney.format(Number(r.total_revenue))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="p-6 text-center text-sm text-muted-foreground">لا بيانات مبيعات بعد</div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}


function Stat({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border p-3 flex items-center gap-3">
      <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">{icon}</div>
      <div className="min-w-0">
        <div className="text-xs text-muted-foreground truncate">{label}</div>
        <div className="font-extrabold text-lg tabular-nums">{nfInt.format(value)}</div>
      </div>
    </div>
  );
}
