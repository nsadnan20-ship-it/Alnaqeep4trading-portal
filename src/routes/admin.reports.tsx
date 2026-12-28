/**
 * تقرير المبيعات والطلبات — المرحلة السادسة
 * -----------------------------------------
 * أُعيد بناء الصفحة على منصة التقارير الموحّدة:
 *  - `ReportShell` للترويسة والبيانات الوصفية.
 *  - `ExportMenu` + `export.service` بدل تصدير XLSX المحلي.
 *  - `format` المركزية بدل `Intl` داخل الصفحة.
 *  - حالات Loading/Empty/Error موحّدة.
 * المسار والسلوك والبيانات كما هي (بدون حذف أي وظيفة).
 */
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, TrendingUp, Users, Package, LayoutGrid } from "lucide-react";
import { reportsRepo } from "@/lib/data/reports.repo";
import { qk, CACHE } from "@/lib/query/keys";
import { getReport } from "@/lib/reports/registry";
import { ReportShell } from "@/components/reports/ReportShell";
import { ExportMenu } from "@/components/reports/ExportMenu";
import { ReportState } from "@/components/reports/ReportStates";
import { RangeFilter, rangeLabel, rangeSince, type RangeKey } from "@/components/reports/ReportFilters";
import { formatAmount, formatCurrency, formatInt, NUM_CLASS } from "@/lib/format";
import { TIER_LABEL } from "@/lib/tiers";
import type { ExportColumn } from "@/lib/export/export.service";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/admin/reports")({
  component: AdminReports,
  head: () => ({
    meta: [
      { title: "تقرير المبيعات والطلبات | بوابة العامري" },
      { name: "description", content: "المبيعات اليومية وأفضل الأصناف والعملاء والتوزيع حسب الفئة." },
    ],
  }),
});

const REPORT = getReport("sales.overview")!;

interface DayRow extends Record<string, unknown> {
  day: string;
  total: number;
}
interface ProductRow extends Record<string, unknown> {
  product: string;
  qty: number;
  total: number;
}
interface CustomerRow extends Record<string, unknown> {
  customer: string;
  count: number;
  total: number;
}

const DAY_COLS: ExportColumn<DayRow>[] = [
  { key: "day", header: "التاريخ", kind: "date" },
  { key: "total", header: "المبيعات", kind: "money" },
];
const PRODUCT_COLS: ExportColumn<ProductRow>[] = [
  { key: "product", header: "الصنف", width: 34 },
  { key: "qty", header: "الكمية", kind: "number" },
  { key: "total", header: "الإجمالي", kind: "money" },
];
const CUSTOMER_COLS: ExportColumn<CustomerRow>[] = [
  { key: "customer", header: "العميل", width: 30 },
  { key: "count", header: "عدد الطلبات", kind: "int" },
  { key: "total", header: "الإجمالي", kind: "money" },
];

function AdminReports() {
  const { profile } = useAuth();
  const [range, setRange] = useState<RangeKey>("30d");
  const since = rangeSince(range);

  const q = useQuery({
    queryKey: qk.reports("sales.overview", { range }),
    queryFn: () => reportsRepo.salesOverview({ since }),
    ...CACHE.reports,
  });

  const orders = q.data?.orders ?? [];
  const items = q.data?.items ?? [];

  const { days, topProducts, topCustomers, tierTotals, totalRev, maxDay, lastUpdated } = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const o of orders) {
      const d = String(o.created_at).slice(0, 10);
      byDay.set(d, (byDay.get(d) ?? 0) + Number(o.total ?? 0));
    }
    const daysArr: DayRow[] = Array.from(byDay.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([day, total]) => ({ day, total }));

    const prodMap = new Map<string, { qty: number; total: number }>();
    for (const it of items) {
      const cur = prodMap.get(String(it.product_name)) ?? { qty: 0, total: 0 };
      cur.qty += Number(it.quantity ?? 0);
      cur.total += Number(it.subtotal ?? 0);
      prodMap.set(String(it.product_name), cur);
    }
    const products: ProductRow[] = Array.from(prodMap.entries())
      .map(([product, v]) => ({ product, qty: v.qty, total: v.total }))
      .sort((a, b) => b.total - a.total);

    const custMap = new Map<string, CustomerRow>();
    for (const o of orders) {
      const key = String(o.user_id);
      const prof = (o as { profiles?: { full_name?: string; shop_name?: string } }).profiles;
      const cur =
        custMap.get(key) ?? { customer: prof?.shop_name || prof?.full_name || "—", count: 0, total: 0 };
      cur.count += 1;
      cur.total += Number(o.total ?? 0);
      custMap.set(key, cur);
    }
    const customers = Array.from(custMap.values()).sort((a, b) => b.total - a.total);

    const tiers: Record<string, number> = { wholesale_wholesale: 0, wholesale: 0, retail: 0 };
    for (const o of orders) tiers[String(o.tier)] = (tiers[String(o.tier)] ?? 0) + Number(o.total ?? 0);

    const latest = orders.reduce<string | null>(
      (acc, o) => (!acc || String(o.created_at) > acc ? String(o.created_at) : acc),
      null,
    );

    return {
      days: daysArr,
      topProducts: products,
      topCustomers: customers,
      tierTotals: tiers,
      totalRev: orders.reduce((s, o) => s + Number(o.total ?? 0), 0),
      maxDay: Math.max(1, ...daysArr.map((d) => d.total)),
      lastUpdated: latest,
    };
  }, [orders, items]);

  const actor = profile?.full_name ?? null;
  const meta = {
    reportId: REPORT.id,
    title: REPORT.name,
    source: REPORT.source,
    period: rangeLabel(range),
    actor,
    sensitive: true,
  };

  return (
    <ReportShell
      report={REPORT}
      period={rangeLabel(range)}
      lastUpdated={lastUpdated}
      dataQuality={
        orders.length === 0 && !q.isLoading
          ? "لا توجد طلبات ضمن الفترة المحددة — المؤشرات المالية غير مكتملة ولا يُعتمد عليها."
          : null
      }
      filters={<RangeFilter value={range} onChange={setRange} />}
      actions={
        <ExportMenu
          rows={days}
          columns={DAY_COLS}
          meta={{ ...meta, title: `${REPORT.name} — المبيعات اليومية` }}
          permission="reports.export"
        />
      }
    >
      <ReportState
        isLoading={q.isLoading}
        error={q.error}
        isEmpty={orders.length === 0}
        onRetry={() => void q.refetch()}
        emptyTitle="لا توجد طلبات في هذه الفترة"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi icon={TrendingUp} label="إجمالي المبيعات" value={formatCurrency(totalRev)} />
          <Kpi icon={BarChart3} label="عدد الطلبات" value={formatInt(orders.length)} />
          <Kpi icon={Package} label="أصناف مباعة" value={formatInt(topProducts.length)} />
          <Kpi icon={Users} label="عملاء نشطون" value={formatInt(topCustomers.length)} />
        </div>

        <Panel
          title="المبيعات اليومية"
          icon={BarChart3}
          action={
            <ExportMenu
              rows={days}
              columns={DAY_COLS}
              meta={{ ...meta, title: `${REPORT.name} — المبيعات اليومية` }}
              permission="reports.export"
              label="تصدير"
              formats={["excel", "csv", "print"]}
            />
          }
        >
          <div className="space-y-1.5">
            {days.map((d) => (
              <div key={d.day} className="flex items-center gap-2 text-xs">
                <span className={`w-24 shrink-0 text-muted-foreground ${NUM_CLASS}`}>{d.day}</span>
                <div className="flex-1 h-4 rounded bg-muted overflow-hidden">
                  <div className="h-full bg-primary" style={{ width: `${(d.total / maxDay) * 100}%` }} />
                </div>
                <span className={`w-28 text-end font-semibold ${NUM_CLASS}`}>{formatAmount(d.total)}</span>
              </div>
            ))}
          </div>
        </Panel>

        <div className="grid gap-3 lg:grid-cols-2">
          <Panel
            title="أفضل الأصناف"
            icon={Package}
            action={
              <ExportMenu
                rows={topProducts}
                columns={PRODUCT_COLS}
                meta={{ ...meta, title: `${REPORT.name} — أفضل الأصناف` }}
                permission="reports.export"
                formats={["excel", "csv", "print"]}
              />
            }
          >
            <SimpleTable
              head={["الصنف", "الكمية", "الإجمالي"]}
              rows={topProducts.slice(0, 10).map((p) => [p.product, formatInt(p.qty), formatAmount(p.total)])}
            />
          </Panel>

          <Panel
            title="أفضل العملاء"
            icon={Users}
            action={
              <ExportMenu
                rows={topCustomers}
                columns={CUSTOMER_COLS}
                meta={{ ...meta, title: `${REPORT.name} — أفضل العملاء` }}
                permission="reports.export"
                formats={["excel", "csv", "print"]}
              />
            }
          >
            <SimpleTable
              head={["العميل", "الطلبات", "الإجمالي"]}
              rows={topCustomers.slice(0, 10).map((c) => [c.customer, formatInt(c.count), formatAmount(c.total)])}
            />
          </Panel>
        </div>

        <Panel title="التوزيع حسب فئة العميل" icon={LayoutGrid}>
          <div className="grid gap-3 sm:grid-cols-3">
            {Object.entries(tierTotals).map(([tier, v]) => (
              <div key={tier} className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">{TIER_LABEL[tier as keyof typeof TIER_LABEL] ?? tier}</p>
                <p className={`text-lg font-bold ${NUM_CLASS}`}>{formatCurrency(v)}</p>
              </div>
            ))}
          </div>
        </Panel>
      </ReportState>
    </ReportShell>
  );
}

function Kpi({ icon: Icon, label, value }: { icon: typeof BarChart3; label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="w-4 h-4 text-primary" /> {label}
      </div>
      <p className={`text-xl font-bold mt-1 ${NUM_CLASS}`}>{value}</p>
    </div>
  );
}

function Panel({
  title,
  icon: Icon,
  action,
  children,
}: {
  title: string;
  icon: typeof BarChart3;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border bg-card p-4 space-y-3 mt-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="font-semibold flex items-center gap-2 text-sm">
          <Icon className="w-4 h-4 text-primary" /> {title}
        </h3>
        {action}
      </div>
      {children}
    </div>
  );
}

function SimpleTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground py-4 text-center">لا توجد بيانات</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-muted-foreground">
            {head.map((h) => (
              <th key={h} className="text-start font-medium py-1.5">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t">
              {r.map((c, j) => (
                <td key={j} className={`py-1.5 ${j > 0 ? NUM_CLASS : ""}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
