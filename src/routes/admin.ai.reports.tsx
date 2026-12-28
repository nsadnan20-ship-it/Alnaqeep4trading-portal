import { createFileRoute } from "@tanstack/react-router";
import { sanitizeRecords } from "@/lib/csv-safe";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useMemo, useState } from "react";
import {
  TrendingUp, TrendingDown, BarChart3, Package, Users, AlertTriangle,
  Download, FileSpreadsheet, FileText, Printer, Search, ArrowUpDown, Lightbulb, Target, ShoppingCart,
} from "lucide-react";
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from "recharts";
import { writeSheetFile, sheetToCsv, safeAoaSheet, safeJsonSheet } from "@/lib/platform/sheets";

export const Route = createFileRoute("/admin/ai/reports")({
  component: AiReports,
});

const nfInt = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 });
const nfNum = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 });
const nfMoney = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 });
const dateFmt = new Intl.DateTimeFormat("ar-EG", { year: "numeric", month: "short", day: "numeric" });

const CHART_COLORS = ["#6366f1", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#06b6d4", "#f43f5e", "#84cc16", "#eab308", "#3b82f6"];

const RECO_COLORS: Record<string, { border: string; iconBg: string; badge: string }> = {
  emerald: { border: "border-emerald-200", iconBg: "bg-emerald-100 text-emerald-700", badge: "bg-emerald-50 text-emerald-700" },
  amber: { border: "border-amber-200", iconBg: "bg-amber-100 text-amber-700", badge: "bg-amber-50 text-amber-700" },
  rose: { border: "border-rose-200", iconBg: "bg-rose-100 text-rose-700", badge: "bg-rose-50 text-rose-700" },
  indigo: { border: "border-indigo-200", iconBg: "bg-indigo-100 text-indigo-700", badge: "bg-indigo-50 text-indigo-700" },
  violet: { border: "border-violet-200", iconBg: "bg-violet-100 text-violet-700", badge: "bg-violet-50 text-violet-700" },
  orange: { border: "border-orange-200", iconBg: "bg-orange-100 text-orange-700", badge: "bg-orange-50 text-orange-700" },
  cyan: { border: "border-cyan-200", iconBg: "bg-cyan-100 text-cyan-700", badge: "bg-cyan-50 text-cyan-700" },
};

type SortDir = "asc" | "desc" | null;

function AiReports() {
  const [months, setMonths] = useState(6);
  const [daysCover, setDaysCover] = useState(14);
  const [activeTab, setActiveTab] = useState<"overview" | "sales" | "products" | "stock" | "customers" | "recommendations">("overview");

  // Data
  const summary = useQuery({
    queryKey: ["ai-summary", months],
    queryFn: async () => (await supabase.rpc("ai_sales_summary", { _months: months })).data ?? [],
  });
  const low = useQuery({
    queryKey: ["ai-low", daysCover],
    queryFn: async () => (await supabase.rpc("ai_low_stock", { _days_cover: daysCover })).data ?? [],
  });
  const products = useQuery({
    queryKey: ["ai-products-snap"],
    queryFn: async () => (await supabase.from("ai_products_snapshot").select("sku,name,unit,category,price,cost").order("created_at", { ascending: false }).limit(5000)).data ?? [],
  });
  const sales = useQuery({
    queryKey: ["ai-sales-snap", months],
    queryFn: async () => {
      const since = new Date(); since.setMonth(since.getMonth() - months);
      const { data } = await supabase.from("ai_sales_snapshot").select("sku,sale_date,quantity,revenue,customer_code").gte("sale_date", since.toISOString().slice(0, 10)).order("sale_date", { ascending: true }).limit(20000);
      return data ?? [];
    },
  });
  const stock = useQuery({
    queryKey: ["ai-stock-snap"],
    queryFn: async () => (await supabase.from("ai_stock_snapshot").select("sku,warehouse,quantity,snapshot_date").order("created_at", { ascending: false }).limit(10000)).data ?? [],
  });
  const customers = useQuery({
    queryKey: ["ai-customers-snap"],
    queryFn: async () => (await supabase.from("ai_customers_snapshot").select("code,name,phone,city,tier").limit(5000)).data ?? [],
  });

  const productMap = useMemo(() => {
    const m = new Map<string, any>();
    (products.data ?? []).forEach((p: any) => { if (p.sku && !m.has(p.sku)) m.set(p.sku, p); });
    return m;
  }, [products.data]);
  const customerMap = useMemo(() => {
    const m = new Map<string, any>();
    (customers.data ?? []).forEach((c: any) => { if (c.code && !m.has(c.code)) m.set(c.code, c); });
    return m;
  }, [customers.data]);

  const withName = (r: any) => {
    const p = productMap.get(r.sku);
    return { ...r, name: p?.name || "", category: p?.category || "", unit: p?.unit || "" };
  };

  const summaryRows = (summary.data ?? []).map(withName);
  const lowRows = (low.data ?? []).map(withName);
  const salesRows = sales.data ?? [];

  // KPIs
  const kpis = useMemo(() => {
    const totalRevenue = summaryRows.reduce((s, r) => s + Number(r.total_revenue || 0), 0);
    const totalQty = summaryRows.reduce((s, r) => s + Number(r.total_qty || 0), 0);
    const activeSkus = summaryRows.length;
    const avgOrderValue = totalQty ? totalRevenue / totalQty : 0;
    return { totalRevenue, totalQty, activeSkus, avgOrderValue, lowStockCount: lowRows.length, customersCount: customers.data?.length ?? 0 };
  }, [summaryRows, lowRows, customers.data]);

  // Charts data
  const salesTrend = useMemo(() => {
    const m = new Map<string, { revenue: number; qty: number }>();
    salesRows.forEach((r: any) => {
      const d = r.sale_date;
      const cur = m.get(d) ?? { revenue: 0, qty: 0 };
      cur.revenue += Number(r.revenue || 0);
      cur.qty += Number(r.quantity || 0);
      m.set(d, cur);
    });
    return Array.from(m.entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([date, v]) => ({ date, ...v }));
  }, [salesRows]);

  const categoryBreakdown = useMemo(() => {
    const m = new Map<string, number>();
    summaryRows.forEach((r) => {
      const cat = r.category || "غير مصنّف";
      m.set(cat, (m.get(cat) ?? 0) + Number(r.total_revenue || 0));
    });
    return Array.from(m.entries()).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 10);
  }, [summaryRows]);

  const topSellersChart = summaryRows.slice(0, 10).map((r) => ({ name: (r.name || r.sku).slice(0, 20), revenue: Number(r.total_revenue), qty: Number(r.total_qty) }));
  const slowRows = [...summaryRows].sort((a, b) => Number(a.total_qty) - Number(b.total_qty)).slice(0, 20);

  // Customers analytics
  const customerStats = useMemo(() => {
    const m = new Map<string, { code: string; qty: number; revenue: number; lastDate: string; orders: number }>();
    salesRows.forEach((r: any) => {
      if (!r.customer_code) return;
      const cur = m.get(r.customer_code) ?? { code: r.customer_code, qty: 0, revenue: 0, lastDate: "", orders: 0 };
      cur.qty += Number(r.quantity || 0);
      cur.revenue += Number(r.revenue || 0);
      cur.orders += 1;
      if (r.sale_date > cur.lastDate) cur.lastDate = r.sale_date;
      m.set(r.customer_code, cur);
    });
    return Array.from(m.values()).map((c) => ({ ...c, name: customerMap.get(c.code)?.name || c.code, city: customerMap.get(c.code)?.city || "" }));
  }, [salesRows, customerMap]);

  const topCustomers = [...customerStats].sort((a, b) => b.revenue - a.revenue).slice(0, 20);
  const dormantCustomers = useMemo(() => {
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 60);
    const cutoffStr = cutoff.toISOString().slice(0, 10);
    return customerStats.filter((c) => c.lastDate && c.lastDate < cutoffStr).sort((a, b) => b.revenue - a.revenue).slice(0, 20);
  }, [customerStats]);

  // Recommendations
  const recommendations = useMemo(() => {
    const recs: { type: string; title: string; reason: string; confidence: number; icon: any; color: string; items?: any[] }[] = [];

    const fast = summaryRows.filter((r) => Number(r.avg_daily) > 0).sort((a, b) => Number(b.avg_daily) - Number(a.avg_daily)).slice(0, 5);
    if (fast.length) recs.push({
      type: "fast", title: "أصناف سريعة الحركة", color: "emerald", icon: TrendingUp,
      reason: `أعلى ${fast.length} أصناف من حيث المتوسط اليومي خلال ${months} أشهر — يُنصح بضمان توفر المخزون.`,
      confidence: 92, items: fast,
    });

    const slow = summaryRows.filter((r) => Number(r.total_qty) < 5).slice(0, 5);
    if (slow.length) recs.push({
      type: "slow", title: "أصناف راكدة", color: "amber", icon: TrendingDown,
      reason: `أصناف بيعت أقل من 5 وحدات خلال ${months} أشهر — يُنصح بعروض تنشيطية أو مراجعة الأسعار.`,
      confidence: 85, items: slow,
    });

    const urgent = lowRows.filter((r) => Number(r.days_left) < 7).slice(0, 5);
    if (urgent.length) recs.push({
      type: "urgent", title: "قرب نفاد المخزون (< 7 أيام)", color: "rose", icon: AlertTriangle,
      reason: "أصناف متوقع نفادها خلال أسبوع بناءً على المتوسط اليومي للمبيعات.",
      confidence: 95, items: urgent,
    });

    const buySuggest = lowRows.slice(0, 10).map((r) => ({ ...r, suggested_qty: Math.ceil(Number(r.avg_daily) * 30) }));
    if (buySuggest.length) recs.push({
      type: "purchase", title: "اقتراحات الشراء (تغطية 30 يوماً)", color: "indigo", icon: ShoppingCart,
      reason: "كمية مقترحة = المتوسط اليومي × 30 يوم لتغطية الطلب لشهر كامل.",
      confidence: 88, items: buySuggest,
    });

    if (topCustomers.length) recs.push({
      type: "best_customers", title: "أفضل العملاء", color: "violet", icon: Users,
      reason: `أعلى ${Math.min(5, topCustomers.length)} عملاء من حيث الإيراد — استهدفهم بعروض حصرية للحفاظ عليهم.`,
      confidence: 90, items: topCustomers.slice(0, 5),
    });

    if (dormantCustomers.length) recs.push({
      type: "dormant", title: "عملاء متوقفون (>60 يوم)", color: "orange", icon: Users,
      reason: "عملاء لم يشتروا منذ 60 يوماً — حملة استرداد قد ترفع المبيعات.",
      confidence: 80, items: dormantCustomers.slice(0, 5),
    });

    if (categoryBreakdown.length) {
      const topCat = categoryBreakdown[0];
      recs.push({
        type: "upsell", title: `فرصة زيادة المبيعات: ${topCat.name}`, color: "cyan", icon: Target,
        reason: `الفئة الأعلى إيراداً بإجمالي ${nfMoney.format(topCat.value)}. وسّع التشكيلة أو ارفع العرض.`,
        confidence: 78,
      });
    }

    return recs;
  }, [summaryRows, lowRows, topCustomers, dormantCustomers, categoryBreakdown, months]);

  const tabs = [
    { id: "overview", label: "نظرة عامة", icon: BarChart3 },
    { id: "sales", label: "المبيعات", icon: TrendingUp },
    { id: "products", label: "الأصناف", icon: Package },
    { id: "stock", label: "المخزون", icon: AlertTriangle },
    { id: "customers", label: "العملاء", icon: Users },
    { id: "recommendations", label: "التوصيات", icon: Lightbulb },
  ] as const;

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="rounded-xl border p-3 bg-white flex flex-wrap gap-3 items-center text-sm print:hidden">
        <label className="flex items-center gap-2 font-semibold">الفترة:
          <select value={months} onChange={(e) => setMonths(Number(e.target.value))} className="border rounded px-2 py-1.5">
            {[1, 3, 6].map((m) => <option key={m} value={m}>آخر {m} {m === 1 ? "شهر" : "أشهر"}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 font-semibold">تغطية المخزون:
          <input type="number" min={1} max={90} value={daysCover} onChange={(e) => setDaysCover(Number(e.target.value))} className="border rounded px-2 py-1.5 w-20" />
          <span className="text-xs text-muted-foreground">يوم</span>
        </label>
        <span className="text-xs text-muted-foreground mr-auto">المصدر: جداول <code className="bg-muted px-1 rounded">ai_*</code> فقط</span>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <KpiCard label="إجمالي الإيرادات" value={nfMoney.format(kpis.totalRevenue)} icon={<TrendingUp />} color="emerald" />
        <KpiCard label="إجمالي الكميات" value={nfInt.format(kpis.totalQty)} icon={<Package />} color="indigo" />
        <KpiCard label="أصناف نشطة" value={nfInt.format(kpis.activeSkus)} icon={<BarChart3 />} color="violet" />
        <KpiCard label="متوسط سعر الوحدة" value={nfNum.format(kpis.avgOrderValue)} icon={<Target />} color="cyan" />
        <KpiCard label="قرب النفاد" value={nfInt.format(kpis.lowStockCount)} icon={<AlertTriangle />} color="rose" />
        <KpiCard label="عملاء" value={nfInt.format(kpis.customersCount)} icon={<Users />} color="amber" />
      </div>

      {/* Tabs */}
      <div className="border-b flex gap-1 overflow-x-auto print:hidden">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button key={t.id} onClick={() => setActiveTab(t.id)} className={`shrink-0 flex items-center gap-2 px-4 h-11 font-semibold text-[15px] border-b-2 transition ${active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {activeTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard title="اتجاه المبيعات اليومي" subtitle={`آخر ${months} أشهر`}>
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={salesTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: any) => nfMoney.format(Number(v))} />
                <Legend />
                <Line type="monotone" dataKey="revenue" name="الإيراد" stroke="#6366f1" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="المبيعات حسب الفئة" subtitle="أعلى 10 فئات">
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={categoryBreakdown} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label={(e: any) => e.name}>
                  {categoryBreakdown.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v: any) => nfMoney.format(Number(v))} />
              </PieChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="أعلى 10 أصناف مبيعاً (إيراد)" className="lg:col-span-2">
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={topSellersChart} margin={{ bottom: 60 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} angle={-25} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: any) => nfMoney.format(Number(v))} />
                <Legend />
                <Bar dataKey="revenue" name="الإيراد" fill="#6366f1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      )}

      {activeTab === "sales" && (
        <DataTable
          title="تحليل المبيعات — كل الأصناف"
          icon={<TrendingUp className="w-5 h-5 text-emerald-600" />}
          rows={summaryRows}
          columns={[
            { key: "name", label: "الصنف", accessor: (r) => r.name || r.sku, render: (r) => <ProductCell name={r.name} sku={r.sku} category={r.category} /> },
            { key: "total_qty", label: "الكمية", numeric: true, accessor: (r) => Number(r.total_qty), render: (r) => nfInt.format(Number(r.total_qty)) },
            { key: "total_revenue", label: "الإيراد", numeric: true, accessor: (r) => Number(r.total_revenue), render: (r) => nfMoney.format(Number(r.total_revenue)) },
            { key: "days_active", label: "أيام نشطة", numeric: true, accessor: (r) => Number(r.days_active), render: (r) => nfInt.format(Number(r.days_active)) },
            { key: "avg_daily", label: "متوسط يومي", numeric: true, accessor: (r) => Number(r.avg_daily), render: (r) => nfNum.format(Number(r.avg_daily)) },
          ]}
          filename="sales-analysis"
        />
      )}

      {activeTab === "products" && (
        <div className="space-y-4">
          <DataTable
            title="الأعلى مبيعاً"
            icon={<TrendingUp className="w-5 h-5 text-emerald-600" />}
            rows={summaryRows.slice(0, 50)}
            columns={topsColumns()}
            filename="top-sellers"
          />
          <DataTable
            title="الأبطأ حركة"
            icon={<TrendingDown className="w-5 h-5 text-amber-600" />}
            rows={slowRows}
            columns={topsColumns()}
            filename="slow-movers"
          />
        </div>
      )}

      {activeTab === "stock" && (
        <div className="space-y-4">
          <ChartCard title="أصناف قريبة النفاد — أيام متبقية">
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={lowRows.slice(0, 15).map((r) => ({ name: (r.name || r.sku).slice(0, 18), days: Number(r.days_left) }))} margin={{ bottom: 60 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} angle={-25} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="days" name="أيام متبقية" fill="#ef4444" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
          <DataTable
            title="أصناف قريبة النفاد"
            icon={<AlertTriangle className="w-5 h-5 text-rose-600" />}
            rows={lowRows}
            columns={[
              { key: "name", label: "الصنف", accessor: (r) => r.name || r.sku, render: (r) => <ProductCell name={r.name} sku={r.sku} category={r.category} /> },
              { key: "current_qty", label: "الرصيد الحالي", numeric: true, accessor: (r) => Number(r.current_qty), render: (r) => nfInt.format(Number(r.current_qty)) },
              { key: "avg_daily", label: "متوسط يومي", numeric: true, accessor: (r) => Number(r.avg_daily), render: (r) => nfNum.format(Number(r.avg_daily)) },
              { key: "days_left", label: "أيام متبقية", numeric: true, accessor: (r) => Number(r.days_left), render: (r) => <span className={Number(r.days_left) < 7 ? "text-rose-600 font-bold" : ""}>{nfNum.format(Number(r.days_left))}</span> },
            ]}
            filename="low-stock"
          />
        </div>
      )}

      {activeTab === "customers" && (
        <div className="space-y-4">
          <DataTable
            title="أفضل العملاء"
            icon={<Users className="w-5 h-5 text-violet-600" />}
            rows={topCustomers}
            columns={[
              { key: "name", label: "العميل", accessor: (r) => r.name, render: (r) => <div><div className="font-semibold">{r.name}</div><div className="text-xs text-muted-foreground" dir="ltr">{r.code}</div></div> },
              { key: "city", label: "المدينة", accessor: (r) => r.city },
              { key: "orders", label: "عدد العمليات", numeric: true, accessor: (r) => r.orders, render: (r) => nfInt.format(r.orders) },
              { key: "qty", label: "الكمية", numeric: true, accessor: (r) => r.qty, render: (r) => nfInt.format(r.qty) },
              { key: "revenue", label: "الإيراد", numeric: true, accessor: (r) => r.revenue, render: (r) => nfMoney.format(r.revenue) },
              { key: "lastDate", label: "آخر عملية", accessor: (r) => r.lastDate, render: (r) => r.lastDate ? dateFmt.format(new Date(r.lastDate)) : "-" },
            ]}
            filename="top-customers"
          />
          <DataTable
            title="عملاء متوقفون (>60 يوم)"
            icon={<Users className="w-5 h-5 text-orange-600" />}
            rows={dormantCustomers}
            columns={[
              { key: "name", label: "العميل", accessor: (r) => r.name, render: (r) => <div><div className="font-semibold">{r.name}</div><div className="text-xs text-muted-foreground" dir="ltr">{r.code}</div></div> },
              { key: "city", label: "المدينة", accessor: (r) => r.city },
              { key: "revenue", label: "الإيراد التاريخي", numeric: true, accessor: (r) => r.revenue, render: (r) => nfMoney.format(r.revenue) },
              { key: "lastDate", label: "آخر عملية", accessor: (r) => r.lastDate, render: (r) => r.lastDate ? dateFmt.format(new Date(r.lastDate)) : "-" },
            ]}
            filename="dormant-customers"
          />
        </div>
      )}

      {activeTab === "recommendations" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {recommendations.map((rec, i) => {
            const Icon = rec.icon;
            const c = RECO_COLORS[rec.color] ?? RECO_COLORS.indigo;
            return (
              <div key={i} className={`rounded-xl border-2 bg-white p-4 ${c.border}`}>
                <div className="flex items-start gap-3">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${c.iconBg}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h3 className="font-bold text-[16px]">{rec.title}</h3>
                      <span className={`text-xs font-bold px-2 py-1 rounded-full ${c.badge}`}>ثقة {rec.confidence}%</span>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{rec.reason}</p>
                    {rec.items && rec.items.length > 0 && (
                      <ul className="mt-3 space-y-1 text-sm">
                        {rec.items.slice(0, 5).map((it: any, k: number) => (
                          <li key={k} className="flex items-center justify-between gap-2 py-1 border-t">
                            <span className="truncate">{it.name || it.sku || it.code}</span>
                            <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                              {it.suggested_qty != null ? `اطلب: ${nfInt.format(it.suggested_qty)}` :
                               it.revenue != null ? nfMoney.format(Number(it.revenue)) :
                               it.days_left != null ? `${nfNum.format(Number(it.days_left))} يوم` :
                               it.avg_daily != null ? `${nfNum.format(Number(it.avg_daily))}/يوم` : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {!recommendations.length && <div className="lg:col-span-2 text-center py-12 text-muted-foreground">لا توجد توصيات — قم بمزامنة البيانات أولاً</div>}
        </div>
      )}
    </div>
  );
}

function topsColumns() {
  return [
    { key: "name", label: "الصنف", accessor: (r: any) => r.name || r.sku, render: (r: any) => <ProductCell name={r.name} sku={r.sku} category={r.category} /> },
    { key: "total_qty", label: "الكمية", numeric: true, accessor: (r: any) => Number(r.total_qty), render: (r: any) => nfInt.format(Number(r.total_qty)) },
    { key: "total_revenue", label: "الإيراد", numeric: true, accessor: (r: any) => Number(r.total_revenue), render: (r: any) => nfMoney.format(Number(r.total_revenue)) },
    { key: "avg_daily", label: "متوسط يومي", numeric: true, accessor: (r: any) => Number(r.avg_daily), render: (r: any) => nfNum.format(Number(r.avg_daily)) },
  ];
}

function ProductCell({ name, sku, category }: { name?: string; sku: string; category?: string }) {
  return (
    <div className="min-w-0">
      <div className="font-semibold text-[14px] truncate">{name || sku}</div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {name && <span dir="ltr">{sku}</span>}
        {category && <span className="px-1.5 py-0.5 bg-muted rounded">{category}</span>}
      </div>
    </div>
  );
}

function KpiCard({ label, value, icon, color }: { label: string; value: string; icon: React.ReactNode; color: string }) {
  const colorMap: Record<string, string> = {
    emerald: "bg-emerald-50 text-emerald-700",
    indigo: "bg-indigo-50 text-indigo-700",
    violet: "bg-violet-50 text-violet-700",
    cyan: "bg-cyan-50 text-cyan-700",
    rose: "bg-rose-50 text-rose-700",
    amber: "bg-amber-50 text-amber-700",
  };
  return (
    <div className="bg-white rounded-xl border p-4">
      <div className="flex items-center gap-2 mb-2">
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${colorMap[color]}`}>{icon}</div>
      </div>
      <div className="text-xs text-muted-foreground font-medium">{label}</div>
      <div className="text-2xl font-extrabold tabular-nums mt-1">{value}</div>
    </div>
  );
}

function ChartCard({ title, subtitle, className, children }: { title: string; subtitle?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`rounded-xl border bg-white p-4 ${className || ""}`}>
      <div className="mb-3">
        <div className="font-bold text-[16px]">{title}</div>
        {subtitle && <div className="text-xs text-muted-foreground mt-0.5">{subtitle}</div>}
      </div>
      {children}
    </div>
  );
}

type Column = {
  key: string;
  label: string;
  numeric?: boolean;
  accessor: (r: any) => any;
  render?: (r: any) => React.ReactNode;
};

function DataTable({ title, icon, rows, columns, filename }: { title: string; icon: React.ReactNode; rows: any[]; columns: Column[]; filename: string }) {
  const [q, setQ] = useState("");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>(null);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    let out = rows;
    if (query) {
      out = out.filter((r) => columns.some((c) => String(c.accessor(r) ?? "").toLowerCase().includes(query)));
    }
    if (sortKey && sortDir) {
      const col = columns.find((c) => c.key === sortKey);
      if (col) {
        out = [...out].sort((a, b) => {
          const av = col.accessor(a); const bv = col.accessor(b);
          if (typeof av === "number" && typeof bv === "number") return sortDir === "asc" ? av - bv : bv - av;
          return sortDir === "asc" ? String(av ?? "").localeCompare(String(bv ?? "")) : String(bv ?? "").localeCompare(String(av ?? ""));
        });
      }
    }
    return out;
  }, [rows, columns, q, sortKey, sortDir]);

  const toggleSort = (key: string) => {
    if (sortKey !== key) { setSortKey(key); setSortDir("desc"); return; }
    setSortDir(sortDir === "desc" ? "asc" : sortDir === "asc" ? null : "desc");
    if (sortDir === "asc") setSortKey(null);
  };

  // كل صف يمر عبر المعالج المركزي قبل كتابته في CSV أو Excel.
  const buildExportRows = () => sanitizeRecords(filtered.map((r) => {
    const o: Record<string, any> = {};
    columns.forEach((c) => { o[c.label] = c.accessor(r); });
    return o;
  }));

  const exportCsv = async () => {
    const csv = await sheetToCsv(buildExportRows());
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    downloadBlob(blob, `${filename}.csv`);
  };
  const exportXlsx = async () => {
    await writeSheetFile([{ name: title.slice(0, 30), rows: buildExportRows() }], `${filename}.xlsx`);
  };
  const exportPdf = async () => {
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(14);
    doc.text(title, 14, 15);
    doc.setFontSize(9);
    doc.text(`Rows: ${filtered.length} — ${new Date().toLocaleString("en-GB")}`, 14, 22);
    autoTable(doc, {
      startY: 28,
      head: [columns.map((c) => c.label)],
      body: filtered.map((r) => columns.map((c) => {
        const v = c.accessor(r);
        return typeof v === "number" ? nfNum.format(v) : String(v ?? "");
      })),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [99, 102, 241] },
    });
    doc.save(`${filename}.pdf`);
  };
  const printReport = () => window.print();

  return (
    <div className="rounded-xl border bg-white overflow-hidden">
      <div className="p-3 border-b flex flex-wrap items-center gap-3">
        <div className="font-bold text-[16px] flex items-center gap-2 flex-1 min-w-0">
          {icon} <span className="truncate">{title}</span>
          <span className="text-xs text-muted-foreground font-normal">({nfInt.format(filtered.length)})</span>
        </div>
        <div className="flex items-center gap-2 flex-wrap print:hidden">
          <div className="relative">
            <Search className="w-4 h-4 absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث..." className="border rounded pl-2 pr-8 py-1.5 text-sm w-44" />
          </div>
          <button onClick={() => void exportCsv()} className="h-9 px-3 rounded border text-xs font-semibold flex items-center gap-1 hover:bg-muted"><Download className="w-3.5 h-3.5" /> CSV</button>
          <button onClick={() => void exportXlsx()} className="h-9 px-3 rounded border text-xs font-semibold flex items-center gap-1 hover:bg-muted"><FileSpreadsheet className="w-3.5 h-3.5" /> Excel</button>
          <button onClick={() => void exportPdf()} className="h-9 px-3 rounded border text-xs font-semibold flex items-center gap-1 hover:bg-muted"><FileText className="w-3.5 h-3.5" /> PDF</button>
          <button onClick={printReport} className="h-9 px-3 rounded border text-xs font-semibold flex items-center gap-1 hover:bg-muted"><Printer className="w-3.5 h-3.5" /> طباعة</button>
        </div>
      </div>
      <div className="w-full overflow-x-auto">
        <table className="w-full text-[14px] min-w-[640px]">
          <thead className="bg-muted/60">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={`p-3 font-bold ${c.numeric ? "text-end" : "text-right"}`}>
                  <button onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1 hover:text-primary">
                    {c.label}
                    <ArrowUpDown className={`w-3 h-3 ${sortKey === c.key ? "text-primary" : "text-muted-foreground/50"}`} />
                    {sortKey === c.key && sortDir && <span className="text-[10px]">{sortDir === "asc" ? "↑" : "↓"}</span>}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((r, i) => (
              <tr key={i} className="border-t hover:bg-muted/30">
                {columns.map((c) => (
                  <td key={c.key} className={`p-3 ${c.numeric ? "tabular-nums text-end" : ""}`}>
                    {c.render ? c.render(r) : String(c.accessor(r) ?? "")}
                  </td>
                ))}
              </tr>
            ))}
            {!filtered.length && <tr><td colSpan={columns.length} className="p-8 text-center text-muted-foreground">لا بيانات</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
