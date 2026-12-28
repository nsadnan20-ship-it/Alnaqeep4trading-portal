/**
 * التوصيات والتنبؤات الذكية — المرحلة السابعة (بند 1: محرك التوصيات + محرك التنبؤ).
 * القراءة فقط: يبني على دوال التحليل الموجودة دون أي كتابة.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { TrendingUp, PackageSearch, Snowflake, Timer } from "lucide-react";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { aiRepo } from "@/lib/data";
import { useSystemConfig } from "@/lib/config/system-config";
import { formatInt, formatNumber, formatAmount } from "@/lib/format";
import { ExportMenu } from "@/components/reports/ExportMenu";

export const Route = createFileRoute("/admin/ai/insights")({
  head: () => ({
    meta: [
      { title: "التوصيات والتنبؤات الذكية | بوابة العامري" },
      { name: "description", content: "محرك توصيات الشراء ومحرك التنبؤ بالطلب لأصناف بوابة العامري." },
      { property: "og:title", content: "التوصيات والتنبؤات الذكية" },
      { property: "og:description", content: "توصيات شراء وتغطية مخزون وتنبؤ بالطلب مبني على بيانات Onyx." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGuard permission="ai.insights.view">
      <Insights />
    </PermissionGuard>
  ),
});

interface Rec extends Record<string, unknown> {
  sku: string;
  name: string;
  currentQty: number;
  avgDaily: number;
  daysLeft: number;
  suggestedQty: number;
  forecastQty: number;
  frozenCapital: number;
  action: string;
}

function Insights() {
  const { config } = useSystemConfig();
  const ai = config.ai;

  const { data, isLoading } = useQuery({
    queryKey: ["ai", "insights", ai.targetCoverDays, ai.forecastHorizonDays],
    queryFn: async () => {
      const [turnover, low] = await Promise.all([aiRepo.inventoryTurnover(6), aiRepo.lowStock(ai.targetCoverDays)]);
      const lowMap = new Map<string, any>((low ?? []).map((r: any) => [r.sku, r]));
      const rows: Rec[] = (turnover ?? []).map((t: any) => {
        const avgDaily = Number(t.avg_daily_sales ?? lowMap.get(t.sku)?.avg_daily ?? 0);
        const qty = Number(t.current_qty ?? 0);
        const daysLeft = avgDaily > 0 ? qty / avgDaily : Infinity;
        const target = avgDaily * ai.targetCoverDays;
        const suggested = Math.max(0, Math.round(target - qty));
        const action =
          avgDaily <= 0 && qty > 0 ? "راكد — خطة تصريف"
          : daysLeft <= 7 ? "شراء عاجل"
          : daysLeft <= ai.targetCoverDays ? "إعادة طلب"
          : "مستقر";
        return {
          sku: t.sku, name: t.name ?? t.sku,
          currentQty: qty, avgDaily,
          daysLeft: Number.isFinite(daysLeft) ? Math.round(daysLeft) : 9999,
          suggestedQty: suggested,
          forecastQty: Math.round(avgDaily * ai.forecastHorizonDays),
          frozenCapital: Number(t.frozen_capital ?? 0),
          action,
        };
      });
      return rows.sort((a, b) => a.daysLeft - b.daysLeft);
    },
  });

  const rows = data ?? [];
  const urgent = rows.filter((r) => r.action === "شراء عاجل");
  const stagnant = rows.filter((r) => r.action === "راكد — خطة تصريف");
  const frozen = stagnant.reduce((s, r) => s + r.frozenCapital, 0);

  const columns = [
    { key: "sku", header: "الصنف" },
    { key: "name", header: "الاسم" },
    { key: "currentQty", header: "الرصيد", kind: "number" as const },
    { key: "avgDaily", header: "متوسط يومي", kind: "number" as const },
    { key: "daysLeft", header: "أيام التغطية", kind: "int" as const },
    { key: "suggestedQty", header: "كمية مقترحة", kind: "int" as const },
    { key: "forecastQty", header: `طلب متوقع (${ai.forecastHorizonDays} يوم)`, kind: "int" as const },
    { key: "frozenCapital", header: "رأس مال مجمّد", kind: "money" as const },
    { key: "action", header: "التوصية" },
  ];

  return (
    <div className="space-y-4" dir="rtl">
      <header className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-lg font-extrabold flex items-center gap-2"><TrendingUp className="w-5 h-5 text-primary" /> التوصيات والتنبؤات</h1>
          <p className="text-sm text-muted-foreground">
            تغطية مستهدفة {ai.targetCoverDays} يومًا — أفق التنبؤ {ai.forecastHorizonDays} يومًا (قابلة للتعديل من إعدادات الذكاء).
          </p>
        </div>
        <ExportMenu rows={rows} columns={columns} permission="reports.export"
          meta={{ reportId: "ai.insights", title: "التوصيات والتنبؤات", source: "ai_stock_snapshot + ai_sales_snapshot" }} />
      </header>

      <div className="grid sm:grid-cols-3 gap-3">
        <KpiCard icon={<PackageSearch className="w-4 h-4" />} label="أصناف بحاجة شراء عاجل" value={formatInt(urgent.length)} />
        <KpiCard icon={<Snowflake className="w-4 h-4" />} label="رأس المال المجمّد" value={formatAmount(frozen)} />
        <KpiCard icon={<Timer className="w-4 h-4" />} label="أصناف راكدة" value={formatInt(stagnant.length)} />
      </div>

      <div className="rounded-2xl border bg-card overflow-auto">
        <table className="w-full text-[12px]">
          <thead className="bg-muted">
            <tr>{columns.map((c) => <th key={c.key} className="p-2 text-right font-bold whitespace-nowrap">{c.header}</th>)}</tr>
          </thead>
          <tbody>
            {isLoading && <tr><td colSpan={columns.length} className="p-6 text-center text-muted-foreground">جارٍ التحليل...</td></tr>}
            {!isLoading && rows.slice(0, 300).map((r) => (
              <tr key={r.sku} className="border-t">
                <td className="p-2 font-mono">{r.sku}</td>
                <td className="p-2 max-w-56 truncate">{r.name}</td>
                <td className="p-2">{formatNumber(r.currentQty)}</td>
                <td className="p-2">{formatNumber(r.avgDaily)}</td>
                <td className="p-2">{r.daysLeft >= 9999 ? "—" : formatInt(r.daysLeft)}</td>
                <td className="p-2 font-bold">{formatInt(r.suggestedQty)}</td>
                <td className="p-2">{formatInt(r.forecastQty)}</td>
                <td className="p-2">{formatAmount(r.frozenCapital)}</td>
                <td className="p-2 whitespace-nowrap">{r.action}</td>
              </tr>
            ))}
            {!isLoading && !rows.length && <tr><td colSpan={columns.length} className="p-6 text-center text-muted-foreground">لا توجد بيانات كافية — نفّذ مزامنة Onyx أولًا</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function KpiCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4">
      <div className="text-[12px] text-muted-foreground flex items-center gap-1.5">{icon} {label}</div>
      <div className="text-2xl font-extrabold mt-1">{value}</div>
    </div>
  );
}
