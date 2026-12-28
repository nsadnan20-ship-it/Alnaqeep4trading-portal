import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useMemo, useState } from "react";
import {
  Gauge, TrendingUp, AlertTriangle, Package, Warehouse, Layers,
  Sparkles, Activity, Target, FileSpreadsheet, FileText, Printer,
  ArrowUpRight, ArrowDownRight, Zap, Snowflake, Clock, ShieldAlert,
  RefreshCw, Info, Database, CalendarDays,
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ScatterChart, Scatter, ZAxis,
} from "recharts";
import { loadSheetEngine, safeAoaSheet, safeJsonSheet } from "@/lib/platform/sheets";
import { LiquidityCommandCenter } from "@/components/LiquidityCommandCenter";

export const Route = createFileRoute("/admin/ai/executive")({
  head: () => ({ meta: [{ title: "التحليل التنفيذي | الذكاء الاصطناعي" }] }),
  component: ExecutivePage,
});
import {
  analyze, classify, nfInt, nfNum, nfPct, dtFmt, dFmt, CHART, VEL_LABEL, VEL_COLOR,
  type StockRow, type MoveRow, type ProdRow, type BatchRow, type Velocity, type Item, type Rec, type Analysis,
} from "@/components/ai/executive/analysis";
import { Kpi, ItemTable } from "@/components/ai/executive/ExecutiveTables";

function ExecutivePage() {
  const [periodDays, setPeriodDays] = useState(30);
  const qc = useQueryClient();

  const stockQ = useQuery({
    queryKey: ["exec-stock"],
    queryFn: async () => (await supabase.from("ai_stock_snapshot").select("sku,warehouse,quantity,snapshot_date").limit(20000)).data ?? [],
  });
  const movesQ = useQuery({
    queryKey: ["exec-moves"],
    queryFn: async () => (await supabase.from("ai_stock_movements_snapshot").select("sku,warehouse,qty_in,qty_out,movement_date").limit(50000)).data ?? [],
  });
  const prodQ = useQuery({
    queryKey: ["exec-products"],
    queryFn: async () => (await supabase.from("ai_products_snapshot").select("sku,name,unit,category,price,cost").limit(20000)).data ?? [],
  });
  const batchesQ = useQuery({
    queryKey: ["exec-batches"],
    queryFn: async () => (await supabase.from("ai_sync_batches").select("id,data_type,rows_count,created_at,source_kind,notes").order("created_at", { ascending: false }).limit(50)).data ?? [] as BatchRow[],
  });

  const loading = stockQ.isLoading || movesQ.isLoading || prodQ.isLoading;
  const hasData = (stockQ.data?.length ?? 0) + (movesQ.data?.length ?? 0) > 0;
  const isRefreshing = stockQ.isFetching || movesQ.isFetching || prodQ.isFetching || batchesQ.isFetching;

  // Source metadata
  const sourceMeta = useMemo(() => {
    const stockDates = ((stockQ.data ?? []) as any[]).map((s) => s.snapshot_date).filter(Boolean).sort();
    const moveDates = ((movesQ.data ?? []) as any[]).map((m) => m.movement_date).filter(Boolean).sort();
    const batches = (batchesQ.data ?? []) as BatchRow[];
    const lastImport = batches[0]?.created_at ?? null;
    const sources = Array.from(new Set(batches.map((b) => b.source_kind || "manual")));
    return {
      stockRange: stockDates.length ? { min: stockDates[0], max: stockDates[stockDates.length - 1] } : null,
      moveRange: moveDates.length ? { min: moveDates[0], max: moveDates[moveDates.length - 1] } : null,
      lastImport,
      sources,
      batchCount: batches.length,
    };
  }, [stockQ.data, movesQ.data, batchesQ.data]);

  const analysis = useMemo<Analysis | null>(() => {
    if (!hasData) return null;
    return analyze(
      (stockQ.data ?? []) as StockRow[],
      (movesQ.data ?? []) as MoveRow[],
      (prodQ.data ?? []) as ProdRow[],
      periodDays,
    );
  }, [stockQ.data, movesQ.data, prodQ.data, hasData, periodDays]);

  const handleRefresh = () => {
    qc.invalidateQueries({ queryKey: ["exec-stock"] });
    qc.invalidateQueries({ queryKey: ["exec-moves"] });
    qc.invalidateQueries({ queryKey: ["exec-products"] });
    qc.invalidateQueries({ queryKey: ["exec-batches"] });
  };

  const exportExcel = async () => {
    if (!analysis) return;
    const a = analysis;
    const XLSX = await loadSheetEngine();
    const wb = XLSX.utils.book_new();

    // 1. Cover / meta
    XLSX.utils.book_append_sheet(wb, safeJsonSheet(XLSX, [
      { المؤشر: "تاريخ إنشاء التقرير", القيمة: new Date().toISOString() },
      { المؤشر: "فترة التحليل (أيام)", القيمة: a.periodDays },
      { المؤشر: "مصدر البيانات", القيمة: (sourceMeta.sources.join(", ") || "manual") + " (ai_* tables فقط)" },
      { المؤشر: "آخر استيراد", القيمة: sourceMeta.lastImport ?? "—" },
      { المؤشر: "نطاق تاريخ المخزون", القيمة: sourceMeta.stockRange ? `${sourceMeta.stockRange.min} → ${sourceMeta.stockRange.max}` : "—" },
      { المؤشر: "نطاق تاريخ الحركة", القيمة: sourceMeta.moveRange ? `${sourceMeta.moveRange.min} → ${sourceMeta.moveRange.max}` : "—" },
      { المؤشر: "عدد دفعات الاستيراد", القيمة: sourceMeta.batchCount },
    ]), "0-معلومات المصدر");

    // 2. Summary KPIs
    XLSX.utils.book_append_sheet(wb, safeJsonSheet(XLSX, [
      { KPI: "إجمالي الأصناف", القيمة: a.totals.skus },
      { KPI: "الأصناف النشطة", القيمة: a.totals.activeSkus },
      { KPI: "الأصناف الراكدة", القيمة: a.totals.deadSkus },
      { KPI: "المخازن", القيمة: a.totals.warehouses },
      { KPI: "المجموعات", القيمة: a.totals.categories },
      { KPI: "قيمة المخزون (تكلفة)", القيمة: Math.round(a.totals.totalValueCost) },
      { KPI: "قيمة المخزون (بيع)", القيمة: Math.round(a.totals.totalValuePrice) },
      { KPI: "إجمالي الوارد", القيمة: a.totals.totalIn },
      { KPI: "إجمالي المنصرف", القيمة: a.totals.totalOut },
      { KPI: "سريعة الحركة", القيمة: a.velocityCounts.fast },
      { KPI: "متوسطة", القيمة: a.velocityCounts.medium },
      { KPI: "بطيئة", القيمة: a.velocityCounts.slow },
      { KPI: "راكدة", القيمة: a.velocityCounts.dead },
    ]), "1-الملخص التنفيذي");

    // 3. Methodology
    XLSX.utils.book_append_sheet(wb, safeJsonSheet(XLSX, [
      { المؤشر: "معدل الاستهلاك اليومي", المعادلة: "qtyOut / periodDays" },
      { المؤشر: "أيام التغطية", المعادلة: "stock / dailyOut  (null إذا dailyOut = 0)" },
      { المؤشر: "معدل الدوران", المعادلة: "qtyOut / max(stock, qtyOut/2)" },
      { المؤشر: "سريع", المعادلة: "dailyOut ≥ 5 أو turnover ≥ 3" },
      { المؤشر: "متوسط", المعادلة: "dailyOut ≥ 1 أو turnover ≥ 1" },
      { المؤشر: "بطيء", المعادلة: "أقل من ذلك" },
      { المؤشر: "راكد", المعادلة: "qtyOut = 0 مع stock > 0" },
      { المؤشر: "حرج", المعادلة: "daysCover < 7" },
      { المؤشر: "منخفض", المعادلة: "daysCover < 14" },
      { المؤشر: "فائض", المعادلة: "daysCover > 120" },
      { المؤشر: "شذوذ", المعادلة: "|z-score| > 2 حيث z = (qtyOut - mean) / std" },
    ]), "2-منهجية الحساب");

    // 4. All items
    XLSX.utils.book_append_sheet(wb, safeJsonSheet(XLSX, a.items.map((i) => ({
      الكود: i.sku, الصنف: i.name, المجموعة: i.category, الوحدة: i.unit,
      "أهم مخزن": i.topWarehouse, "كل المخازن": i.warehouses.join(", "),
      الرصيد: i.stock, "قيمة المخزون": Math.round(i.stockValue),
      الوارد: i.qtyIn, المنصرف: i.qtyOut, الصافي: i.net,
      "معدل الدوران": Number(i.turnover.toFixed(2)),
      "أيام التغطية": i.daysCover !== null ? Math.round(i.daysCover) : "—",
      التصنيف: VEL_LABEL[i.velocity], الحالة: i.status,
    }))), "3-كل الأصناف");

    XLSX.utils.book_append_sheet(wb, safeJsonSheet(XLSX, a.warehouseStats.map((w) => ({
      المخزن: w.warehouse, "عدد الأصناف": w.skus, الوحدات: w.units,
      "قيمة المخزون": Math.round(w.valueCost), الوارد: w.qtyIn, المنصرف: w.qtyOut,
      "معدل الدوران": Number(w.turnover.toFixed(2)),
    }))), "4-أداء المخازن");

    XLSX.utils.book_append_sheet(wb, safeJsonSheet(XLSX, a.categoryStats.map((c) => ({
      المجموعة: c.category, "عدد الأصناف": c.skus, الوحدات: c.units,
      "قيمة المخزون": Math.round(c.valueCost), المنصرف: c.qtyOut,
      "نسبة القيمة": `${(c.share * 100).toFixed(1)}%`,
    }))), "5-تحليل المجموعات");

    XLSX.utils.book_append_sheet(wb, safeJsonSheet(XLSX, a.criticalItems.map((i) => ({
      الكود: i.sku, الصنف: i.name, "أهم مخزن": i.topWarehouse,
      الرصيد: i.stock, المنصرف: i.qtyOut,
      "أيام التغطية": i.daysCover !== null ? Math.round(i.daysCover) : "—",
      الحالة: i.status,
    }))), "6-قريبة من النفاد");

    XLSX.utils.book_append_sheet(wb, safeJsonSheet(XLSX, a.overstockItems.map((i) => ({
      الكود: i.sku, الصنف: i.name, "أهم مخزن": i.topWarehouse,
      الرصيد: i.stock, المنصرف: i.qtyOut,
      "أيام التغطية": i.daysCover !== null ? Math.round(i.daysCover) : "—",
      "قيمة المخزون": Math.round(i.stockValue),
    }))), "7-الفائض");

    XLSX.utils.book_append_sheet(wb, safeJsonSheet(XLSX, a.deadItems.map((i) => ({
      الكود: i.sku, الصنف: i.name, "أهم مخزن": i.topWarehouse,
      الرصيد: i.stock, "قيمة مجمّدة": Math.round(i.stockValue),
    }))), "8-الأصناف الراكدة");

    XLSX.utils.book_append_sheet(wb, safeJsonSheet(XLSX, a.fastItems.map((i) => ({
      الكود: i.sku, الصنف: i.name, "أهم مخزن": i.topWarehouse,
      الرصيد: i.stock, المنصرف: i.qtyOut,
      "معدل الدوران": Number(i.turnover.toFixed(2)),
    }))), "9-السريعة");

    XLSX.utils.book_append_sheet(wb, safeJsonSheet(XLSX, a.anomalies.map((an) => ({
      الكود: an.sku, الصنف: an.name, المخزن: an.warehouse,
      الوارد: an.qtyIn, المنصرف: an.qtyOut,
      "z-score": Number(an.zscore.toFixed(2)), السبب: an.reason,
    }))), "10-الشذوذ");

    XLSX.utils.book_append_sheet(wb, safeJsonSheet(XLSX, a.forecasts.map((f) => ({
      الكود: f.sku, الصنف: f.name, المخزن: f.warehouse,
      التوقع: f.predicted, "الأفق الزمني": f.horizon,
      الرصيد: f.stock, المنصرف: f.qtyOut,
      "أيام التغطية": f.daysCover !== null ? Math.round(f.daysCover) : "—",
    }))), "11-التوقعات");

    // Recommendations expanded (one row per affected SKU)
    const recRows: any[] = [];
    for (const r of a.recommendations) {
      if (r.affected.length === 0) {
        recRows.push({ الأولوية: r.priority, التوصية: r.title, السبب: r.reason, الثقة: `${Math.round(r.confidence * 100)}%`, الصنف: "—", المخزن: "—", المؤشر: "—" });
      } else {
        for (const af of r.affected) {
          recRows.push({
            الأولوية: r.priority, التوصية: r.title, السبب: r.reason,
            الثقة: `${Math.round(r.confidence * 100)}%`,
            الكود: af.sku, الصنف: af.name, المخزن: af.warehouse, المؤشر: af.metric,
          });
        }
      }
    }
    XLSX.utils.book_append_sheet(wb, safeJsonSheet(XLSX, recRows), "12-التوصيات");

    if (a.hasTimeSeries) {
      XLSX.utils.book_append_sheet(wb, safeJsonSheet(XLSX, a.monthlySeries.map((m) => ({
        الشهر: m.month, الوارد: m.qtyIn, المنصرف: m.qtyOut, الصافي: m.net,
      }))), "13-المقارنة الشهرية");
    }

    XLSX.writeFile(wb, `تحليل-تنفيذي-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const exportPDF = async () => {
    if (!analysis) return;
    const a = analysis;
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
    const doc = new jsPDF({ orientation: "landscape" });
    let y = 14;
    doc.setFontSize(16); doc.text("Al-Amri Executive Intelligence Report", 14, y); y += 6;
    doc.setFontSize(9);
    doc.text(`Generated: ${new Date().toISOString()} | Period: ${a.periodDays}d | Source: ai_* (Onyx import only)`, 14, y); y += 4;
    doc.text(`Last import: ${sourceMeta.lastImport ?? "-"} | Stock range: ${sourceMeta.stockRange ? sourceMeta.stockRange.min + " to " + sourceMeta.stockRange.max : "-"}`, 14, y); y += 4;
    doc.text(`Moves range: ${sourceMeta.moveRange ? sourceMeta.moveRange.min + " to " + sourceMeta.moveRange.max : "-"} | Batches: ${sourceMeta.batchCount}`, 14, y); y += 2;

    autoTable(doc, { startY: y + 4, head: [["KPI", "Value"]], body: [
      ["Total SKUs", nfInt.format(a.totals.skus)],
      ["Active", nfInt.format(a.totals.activeSkus)],
      ["Dead", nfInt.format(a.totals.deadSkus)],
      ["Warehouses", String(a.totals.warehouses)],
      ["Categories", String(a.totals.categories)],
      ["Inventory value (cost)", nfInt.format(a.totals.totalValueCost)],
      ["Inventory value (price)", nfInt.format(a.totals.totalValuePrice)],
      ["Inbound", nfInt.format(a.totals.totalIn)],
      ["Outbound", nfInt.format(a.totals.totalOut)],
      ["Fast / Medium / Slow / Dead", `${a.velocityCounts.fast} / ${a.velocityCounts.medium} / ${a.velocityCounts.slow} / ${a.velocityCounts.dead}`],
    ] });

    autoTable(doc, { head: [["Formula", "Expression"]], body: [
      ["Daily out", "qtyOut / periodDays"],
      ["Days of coverage", "stock / dailyOut"],
      ["Turnover", "qtyOut / max(stock, qtyOut/2)"],
      ["Fast", "dailyOut >= 5 or turnover >= 3"],
      ["Critical", "daysCover < 7"],
      ["Overstock", "daysCover > 120"],
      ["Anomaly", "|z| > 2 where z = (qtyOut-mean)/std"],
    ] });

    autoTable(doc, { head: [["Warehouse", "SKUs", "Units", "Value", "In", "Out", "Turnover"]],
      body: a.warehouseStats.map((w) => [w.warehouse, nfInt.format(w.skus), nfInt.format(w.units), nfInt.format(w.valueCost), nfInt.format(w.qtyIn), nfInt.format(w.qtyOut), nfNum.format(w.turnover)]),
    });

    autoTable(doc, { head: [["Category", "SKUs", "Value", "Out", "Share"]],
      body: a.categoryStats.map((c) => [c.category, nfInt.format(c.skus), nfInt.format(c.valueCost), nfInt.format(c.qtyOut), `${(c.share * 100).toFixed(1)}%`]),
    });

    autoTable(doc, { head: [["#", "Priority", "Recommendation", "Conf"]],
      body: a.recommendations.map((r, i) => [String(i + 1), String(r.priority), r.title, `${Math.round(r.confidence * 100)}%`]),
    });

    // Detailed rec affected SKUs
    for (const r of a.recommendations) {
      if (!r.affected.length) continue;
      autoTable(doc, { head: [[`P${r.priority}`, r.title.slice(0, 60)]], body: [[r.reason, ""]] });
      autoTable(doc, { head: [["SKU", "Name", "Warehouse", "Metric"]],
        body: r.affected.slice(0, 15).map((af) => [af.sku, af.name.slice(0, 40), af.warehouse, af.metric.slice(0, 60)]),
      });
    }

    autoTable(doc, { head: [["Critical SKU", "Stock", "Out", "DaysCover", "Warehouse"]],
      body: a.criticalItems.slice(0, 40).map((i) => [i.sku, nfInt.format(i.stock), nfInt.format(i.qtyOut), i.daysCover !== null ? String(Math.round(i.daysCover)) : "-", i.topWarehouse]),
    });
    autoTable(doc, { head: [["Dead SKU", "Stock", "Value", "Warehouse"]],
      body: a.deadItems.slice(0, 40).map((i) => [i.sku, nfInt.format(i.stock), nfInt.format(i.stockValue), i.topWarehouse]),
    });
    autoTable(doc, { head: [["Anomaly SKU", "Warehouse", "In", "Out", "z", "Reason"]],
      body: a.anomalies.slice(0, 30).map((an) => [an.sku, an.warehouse, nfInt.format(an.qtyIn), nfInt.format(an.qtyOut), an.zscore.toFixed(2), an.reason.slice(0, 60)]),
    });
    autoTable(doc, { head: [["Forecast SKU", "Warehouse", "Type", "Horizon", "Stock", "Out", "DaysCover"]],
      body: a.forecasts.slice(0, 40).map((f) => [f.sku, f.warehouse, f.predicted, f.horizon, nfInt.format(f.stock), nfInt.format(f.qtyOut), f.daysCover !== null ? String(Math.round(f.daysCover)) : "-"]),
    });
    if (a.hasTimeSeries) {
      autoTable(doc, { head: [["Month", "In", "Out", "Net"]],
        body: a.monthlySeries.map((m) => [m.month, nfInt.format(m.qtyIn), nfInt.format(m.qtyOut), nfInt.format(m.net)]),
      });
    }

    doc.save(`executive-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  if (loading) return <div className="p-8 text-center text-muted-foreground">جارٍ تحميل البيانات...</div>;
  if (!hasData || !analysis) return (
    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-8 text-center">
      <AlertTriangle className="w-12 h-12 text-amber-600 mx-auto mb-3" />
      <h3 className="text-lg font-bold text-amber-900 mb-2">لا توجد بيانات كافية</h3>
      <p className="text-amber-800 text-sm">تعتمد هذه الشاشة على البيانات المباشرة لحركة التطبيق (مبيعات، مشتريات، مخزون، حركات عملاء، أسعار). لم تُسجَّل حركة كافية بعد.</p>
    </div>
  );

  const a = analysis;
  const velocityPie = (Object.keys(a.velocityCounts) as Velocity[]).map((k) => ({ name: VEL_LABEL[k], value: a.velocityCounts[k], key: k }));

  return (
    <div className="space-y-6" dir="rtl">
      <LiquidityCommandCenter />
      {/* Header + actions */}
      <div className="bg-gradient-to-l from-indigo-600 via-purple-600 to-fuchsia-600 text-white rounded-2xl p-5 shadow-soft">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-2xl font-extrabold flex items-center gap-2"><Gauge className="w-6 h-6" /> التحليل التنفيذي الذكي</h2>
            <p className="text-white/85 text-sm mt-1">تعتمد هذه الشاشة على البيانات المباشرة لحركة التطبيق (مبيعات، مشتريات، مخزون، حركات عملاء، أسعار).</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <label className="text-xs bg-white/15 rounded-lg px-2 h-9 flex items-center gap-2">
              فترة التحليل:
              <select value={periodDays} onChange={(e) => setPeriodDays(Number(e.target.value))} className="bg-white/20 rounded px-2 py-1 text-white outline-none">
                <option value={7} className="text-black">7 أيام</option>
                <option value={14} className="text-black">14 يوم</option>
                <option value={30} className="text-black">30 يوم</option>
                <option value={60} className="text-black">60 يوم</option>
                <option value={90} className="text-black">90 يوم</option>
              </select>
            </label>
            <button onClick={handleRefresh} disabled={isRefreshing} className="h-9 px-3 rounded-lg bg-white/20 text-white font-semibold text-sm flex items-center gap-1 hover:bg-white/30 disabled:opacity-50">
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} /> تحديث التحليل
            </button>
            <button onClick={() => void exportExcel()} className="h-9 px-3 rounded-lg bg-white text-indigo-700 font-semibold text-sm flex items-center gap-1 hover:bg-white/90">
              <FileSpreadsheet className="w-4 h-4" /> Excel
            </button>
            <button onClick={() => void exportPDF()} className="h-9 px-3 rounded-lg bg-white/20 text-white font-semibold text-sm flex items-center gap-1 hover:bg-white/30">
              <FileText className="w-4 h-4" /> PDF
            </button>
            <button onClick={() => window.print()} className="h-9 px-3 rounded-lg bg-white/20 text-white font-semibold text-sm flex items-center gap-1 hover:bg-white/30 print:hidden">
              <Printer className="w-4 h-4" /> طباعة
            </button>
          </div>
        </div>
      </div>

      {/* Source metadata banner */}
      <section className="bg-slate-50 border border-slate-200 rounded-2xl p-4 grid md:grid-cols-4 gap-3 text-sm">
        <div className="flex items-start gap-2">
          <Database className="w-4 h-4 text-slate-600 mt-0.5" />
          <div>
            <div className="text-[11px] text-slate-500">مصدر البيانات</div>
            <div className="font-bold">{sourceMeta.sources.join("، ") || "manual"} <span className="text-[11px] text-slate-500">(ai_* فقط)</span></div>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <CalendarDays className="w-4 h-4 text-slate-600 mt-0.5" />
          <div>
            <div className="text-[11px] text-slate-500">تاريخ المخزون</div>
            <div className="font-bold">{sourceMeta.stockRange ? (sourceMeta.stockRange.min === sourceMeta.stockRange.max ? dFmt.format(new Date(sourceMeta.stockRange.min)) : `${dFmt.format(new Date(sourceMeta.stockRange.min))} → ${dFmt.format(new Date(sourceMeta.stockRange.max))}`) : "—"}</div>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <CalendarDays className="w-4 h-4 text-slate-600 mt-0.5" />
          <div>
            <div className="text-[11px] text-slate-500">تاريخ الحركة</div>
            <div className="font-bold">{sourceMeta.moveRange ? (sourceMeta.moveRange.min === sourceMeta.moveRange.max ? dFmt.format(new Date(sourceMeta.moveRange.min)) : `${dFmt.format(new Date(sourceMeta.moveRange.min))} → ${dFmt.format(new Date(sourceMeta.moveRange.max))}`) : "—"}</div>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <RefreshCw className="w-4 h-4 text-slate-600 mt-0.5" />
          <div>
            <div className="text-[11px] text-slate-500">آخر تحديث للاستيراد</div>
            <div className="font-bold">{sourceMeta.lastImport ? dtFmt.format(new Date(sourceMeta.lastImport)) : "—"} <span className="text-[11px] text-slate-500">({sourceMeta.batchCount} دفعة)</span></div>
          </div>
        </div>
      </section>

      {/* Executive summary */}
      <section className="bg-card border rounded-2xl p-5">
        <h3 className="font-bold text-lg mb-3 flex items-center gap-2"><Sparkles className="w-5 h-5 text-indigo-600" /> الملخص التنفيذي</h3>
        <div className="prose prose-sm max-w-none text-foreground/90 leading-relaxed">
          <p>
            يشمل التحليل <strong>{nfInt.format(a.totals.skus)}</strong> صنف موزّعة على <strong>{a.totals.warehouses}</strong> مخزن و <strong>{a.totals.categories}</strong> مجموعة.
            القيمة الإجمالية للمخزون بالتكلفة تبلغ <strong>{nfInt.format(a.totals.totalValueCost)}</strong> وبسعر البيع <strong>{nfInt.format(a.totals.totalValuePrice)}</strong>.
            خلال الفترة تم توريد <strong>{nfInt.format(a.totals.totalIn)}</strong> وحدة وصرف <strong>{nfInt.format(a.totals.totalOut)}</strong> وحدة (صافي {a.totals.totalNet >= 0 ? "زيادة" : "نقص"} {nfInt.format(Math.abs(a.totals.totalNet))}).
          </p>
          <p>
            من إجمالي الأصناف: <strong className="text-emerald-700">{a.velocityCounts.fast}</strong> سريعة الحركة،
            <strong className="text-indigo-700"> {a.velocityCounts.medium}</strong> متوسطة،
            <strong className="text-amber-700"> {a.velocityCounts.slow}</strong> بطيئة،
            <strong className="text-rose-700"> {a.velocityCounts.dead}</strong> راكدة.
            هناك <strong className="text-rose-700">{a.criticalItems.filter((i) => i.status === "critical").length}</strong> صنف بحاجة إعادة طلب عاجلة،
            و <strong className="text-amber-700">{a.overstockItems.length}</strong> صنف بمخزون فائض،
            و <strong>{a.anomalies.length}</strong> نمط حركة غير طبيعي يستحق المراجعة.
          </p>
        </div>
      </section>

      {/* Methodology (collapsible) */}
      <details className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
        <summary className="cursor-pointer font-bold flex items-center gap-2"><Info className="w-4 h-4 text-slate-600" /> منهجية الحساب (المعادلات المستخدمة)</summary>
        <div className="mt-3 grid md:grid-cols-2 gap-2 text-xs">
          {[
            ["معدل الاستهلاك اليومي", "qtyOut / periodDays"],
            ["أيام التغطية (Days of Coverage)", "stock / dailyOut  →  null إذا dailyOut = 0"],
            ["معدل الدوران (Inventory Turnover)", "qtyOut / max(stock, qtyOut/2)"],
            ["سريع الحركة", "dailyOut ≥ 5  أو  turnover ≥ 3"],
            ["متوسط", "dailyOut ≥ 1  أو  turnover ≥ 1"],
            ["بطيء", "أقل من ذلك مع qtyOut > 0"],
            ["راكد", "qtyOut = 0 مع stock > 0"],
            ["حرج", "daysCover < 7"],
            ["منخفض", "daysCover < 14"],
            ["فائض", "daysCover > 120"],
            ["الشذوذ (Anomaly)", "|z| > 2 حيث z = (qtyOut − mean) / std"],
            ["التوقعات", "أصناف daysCover < 60 (نفاد) أو qtyIn > 2× qtyOut & stock > 100 (تراكم)"],
          ].map(([k, v]) => (
            <div key={k} className="bg-white border rounded p-2 flex justify-between gap-3">
              <span className="font-semibold">{k}</span>
              <code className="text-[11px] text-indigo-700" dir="ltr">{v}</code>
            </div>
          ))}
        </div>
      </details>

      {/* KPI cards */}
      <section className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <Kpi icon={<Package />} label="إجمالي الأصناف" value={nfInt.format(a.totals.skus)} tone="indigo" />
        <Kpi icon={<Warehouse />} label="المخازن" value={String(a.totals.warehouses)} tone="cyan" />
        <Kpi icon={<Layers />} label="المجموعات" value={String(a.totals.categories)} tone="violet" />
        <Kpi icon={<TrendingUp />} label="قيمة المخزون (تكلفة)" value={nfInt.format(a.totals.totalValueCost)} tone="emerald" />
        <Kpi icon={<ArrowDownRight />} label="إجمالي الوارد" value={nfInt.format(a.totals.totalIn)} tone="teal" />
        <Kpi icon={<ArrowUpRight />} label="إجمالي المنصرف" value={nfInt.format(a.totals.totalOut)} tone="amber" />
        <Kpi icon={<Zap />} label="سريعة الحركة" value={nfInt.format(a.velocityCounts.fast)} tone="emerald" />
        <Kpi icon={<Snowflake />} label="راكدة" value={nfInt.format(a.velocityCounts.dead)} tone="rose" />
        <Kpi icon={<ShieldAlert />} label="حرجة (< 7 أيام)" value={nfInt.format(a.criticalItems.filter((i) => i.status === "critical").length)} tone="rose" />
        <Kpi icon={<Package />} label="فائض (> 120 يوم)" value={nfInt.format(a.overstockItems.length)} tone="orange" />
        <Kpi icon={<Activity />} label="أنماط شاذّة" value={nfInt.format(a.anomalies.length)} tone="violet" />
        <Kpi icon={<Target />} label="نسبة الأصناف النشطة" value={a.totals.skus ? nfPct.format(a.totals.activeSkus / a.totals.skus) : "-"} tone="indigo" />
      </section>

      {/* Monthly time-series (only when data spans multiple months) */}
      {a.hasTimeSeries ? (
        <section className="bg-card border rounded-2xl p-5">
          <h3 className="font-bold mb-3 flex items-center gap-2"><Clock className="w-4 h-4 text-indigo-600" /> المقارنة الزمنية (شهري)</h3>
          <div className="h-72">
            <ResponsiveContainer>
              <LineChart data={a.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip formatter={(v: any) => nfInt.format(Number(v))} />
                <Legend />
                <Line type="monotone" dataKey="qtyIn" stroke="#10b981" name="الوارد" strokeWidth={2} />
                <Line type="monotone" dataKey="qtyOut" stroke="#f59e0b" name="المنصرف" strokeWidth={2} />
                <Line type="monotone" dataKey="net" stroke="#6366f1" name="الصافي" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      ) : (
        <section className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-sm text-amber-900 flex items-start gap-2">
          <Info className="w-4 h-4 mt-0.5" />
          <div>
            <strong>المقارنة الزمنية غير متاحة:</strong> بيانات حركة الأصناف المُستوردة تغطي نقطة زمنية واحدة فقط. استورد تقارير حركة لأشهر متعددة من أونكس لتفعيل الرسم البياني الشهري.
          </div>
        </section>
      )}

      {/* Recommendations */}
      <section className="bg-card border rounded-2xl p-5">
        <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><Target className="w-5 h-5 text-rose-600" /> التوصيات الإدارية (مرتبطة بأصناف ومخازن فعلية)</h3>
        <div className="space-y-4">
          {a.recommendations.map((r) => {
            const border = r.priority === 1 ? "border-rose-300 bg-rose-50" : r.priority === 2 ? "border-amber-300 bg-amber-50" : "border-indigo-200 bg-indigo-50";
            const badge = r.priority === 1 ? "bg-rose-600" : r.priority === 2 ? "bg-amber-600" : "bg-indigo-600";
            return (
              <div key={r.id} className={`border rounded-xl p-4 ${border}`}>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="font-bold">{r.title}</div>
                  <span className={`text-white text-[10px] font-bold px-2 py-0.5 rounded ${badge}`}>أولوية {r.priority}</span>
                </div>
                <p className="text-sm text-foreground/80 leading-relaxed mb-2">{r.detail}</p>
                <div className="text-[11px] text-muted-foreground border-t pt-2 mt-2 flex items-center justify-between flex-wrap gap-2">
                  <span>السبب: <code className="text-indigo-700" dir="ltr">{r.reason}</code></span>
                  <span className="font-semibold">مستوى الثقة: {Math.round(r.confidence * 100)}%</span>
                </div>
                {r.affected.length > 0 && (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-white/60"><tr>
                        <th className="p-1.5 text-right">الكود</th>
                        <th className="p-1.5 text-right">الصنف</th>
                        <th className="p-1.5 text-right">المخزن</th>
                        <th className="p-1.5 text-right">المؤشر</th>
                      </tr></thead>
                      <tbody>
                        {r.affected.slice(0, 15).map((af, i) => (
                          <tr key={`${r.id}-${i}`} className="border-t border-white/70">
                            <td className="p-1.5 font-mono text-[10px]" dir="ltr">{af.sku}</td>
                            <td className="p-1.5">{af.name}</td>
                            <td className="p-1.5">{af.warehouse}</td>
                            <td className="p-1.5 text-muted-foreground">{af.metric}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {r.affected.length > 15 && <div className="text-[11px] text-muted-foreground mt-1">+ {r.affected.length - 15} صنف إضافي في ملف Excel المصدَّر</div>}
                  </div>
                )}
              </div>
            );
          })}
          {!a.recommendations.length && <div className="text-sm text-muted-foreground text-center py-6">لا توصيات حاليًا — البيانات مستقرة.</div>}
        </div>
      </section>

      {/* Velocity + Category charts */}
      <div className="grid lg:grid-cols-2 gap-4">
        <section className="bg-card border rounded-2xl p-5">
          <h3 className="font-bold mb-3 flex items-center gap-2"><Zap className="w-4 h-4 text-emerald-600" /> تصنيف حركة الأصناف</h3>
          <div className="h-72">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={velocityPie} dataKey="value" nameKey="name" innerRadius={50} outerRadius={95} label>
                  {velocityPie.map((v) => <Cell key={v.key} fill={VEL_COLOR[v.key]} />)}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-card border rounded-2xl p-5">
          <h3 className="font-bold mb-3 flex items-center gap-2"><Layers className="w-4 h-4 text-violet-600" /> توزيع القيمة حسب المجموعة</h3>
          <div className="h-72">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={a.categoryStats.slice(0, 10)} dataKey="valueCost" nameKey="category" outerRadius={95} label={(e: any) => `${((e.share ?? 0) * 100).toFixed(0)}%`}>
                  {a.categoryStats.slice(0, 10).map((_, i) => <Cell key={i} fill={CHART[i % CHART.length]} />)}
                </Pie>
                <Tooltip formatter={(v: any) => nfInt.format(Number(v))} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Warehouse comparison */}
      <section className="bg-card border rounded-2xl p-5">
        <h3 className="font-bold mb-3 flex items-center gap-2"><Warehouse className="w-4 h-4 text-cyan-600" /> مقارنة أداء المخازن</h3>
        <div className="h-72 mb-3">
          <ResponsiveContainer>
            <BarChart data={a.warehouseStats}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="warehouse" />
              <YAxis yAxisId="l" />
              <YAxis yAxisId="r" orientation="right" />
              <Tooltip formatter={(v: any) => nfInt.format(Number(v))} />
              <Legend />
              <Bar yAxisId="l" dataKey="qtyIn" name="الوارد" fill="#10b981" />
              <Bar yAxisId="l" dataKey="qtyOut" name="المنصرف" fill="#f59e0b" />
              <Bar yAxisId="r" dataKey="turnover" name="معدل الدوران" fill="#6366f1" />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="overflow-x-auto text-sm">
          <table className="w-full text-right">
            <thead className="bg-muted/50"><tr>
              <th className="p-2">المخزن</th><th className="p-2">الأصناف</th><th className="p-2">الوحدات</th>
              <th className="p-2">قيمة المخزون</th><th className="p-2">وارد</th><th className="p-2">منصرف</th>
              <th className="p-2">معدل الدوران</th>
            </tr></thead>
            <tbody>
              {a.warehouseStats.map((w) => (
                <tr key={w.warehouse} className="border-t">
                  <td className="p-2 font-semibold">{w.warehouse}</td>
                  <td className="p-2">{nfInt.format(w.skus)}</td>
                  <td className="p-2">{nfInt.format(w.units)}</td>
                  <td className="p-2">{nfInt.format(w.valueCost)}</td>
                  <td className="p-2 text-emerald-700">{nfInt.format(w.qtyIn)}</td>
                  <td className="p-2 text-amber-700">{nfInt.format(w.qtyOut)}</td>
                  <td className="p-2 font-bold">{nfNum.format(w.turnover)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Critical / Overstock / Dead tables */}
      <div className="grid lg:grid-cols-3 gap-4">
        <ItemTable title="قريبة من النفاد" icon={<ShieldAlert className="w-4 h-4 text-rose-600" />} items={a.criticalItems} kind="critical" />
        <ItemTable title="فائض / بطيء التصريف" icon={<Package className="w-4 h-4 text-orange-600" />} items={a.overstockItems} kind="overstock" />
        <ItemTable title="أصناف راكدة" icon={<Snowflake className="w-4 h-4 text-slate-600" />} items={a.deadItems} kind="dead" />
      </div>

      {/* Forecast */}
      <section className="bg-card border rounded-2xl p-5">
        <h3 className="font-bold mb-3 flex items-center gap-2"><Clock className="w-4 h-4 text-fuchsia-600" /> التوقعات المستقبلية</h3>
        <div className="overflow-x-auto text-sm">
          <table className="w-full text-right">
            <thead className="bg-muted/50"><tr>
              <th className="p-2">الصنف</th><th className="p-2">الكود</th><th className="p-2">المخزن</th><th className="p-2">التوقع</th>
              <th className="p-2">الأفق الزمني</th><th className="p-2">الرصيد</th><th className="p-2">المنصرف</th><th className="p-2">أيام التغطية</th>
            </tr></thead>
            <tbody>
              {a.forecasts.slice(0, 30).map((f, i) => (
                <tr key={`${f.sku}-${i}`} className="border-t">
                  <td className="p-2">{f.name}</td>
                  <td className="p-2 font-mono text-xs" dir="ltr">{f.sku}</td>
                  <td className="p-2">{f.warehouse}</td>
                  <td className={`p-2 font-semibold ${f.predicted === "نفاد متوقع" ? "text-rose-700" : "text-orange-700"}`}>{f.predicted}</td>
                  <td className="p-2">{f.horizon}</td>
                  <td className="p-2">{nfInt.format(f.stock)}</td>
                  <td className="p-2">{nfInt.format(f.qtyOut)}</td>
                  <td className="p-2">{f.daysCover !== null ? nfInt.format(Math.round(f.daysCover)) : "—"}</td>
                </tr>
              ))}
              {!a.forecasts.length && <tr><td colSpan={8} className="p-6 text-center text-muted-foreground">لا توقعات — البيانات مستقرة.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {/* Anomalies + Scatter */}
      <div className="grid lg:grid-cols-2 gap-4">
        <section className="bg-card border rounded-2xl p-5">
          <h3 className="font-bold mb-3 flex items-center gap-2"><Activity className="w-4 h-4 text-violet-600" /> اكتشاف الأنماط غير الطبيعية</h3>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {a.anomalies.map((an, i) => (
              <div key={`${an.sku}-${an.warehouse}-${i}`} className="border rounded-lg p-2 text-xs bg-violet-50/40">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{an.name}</span>
                  <span className="font-mono text-[10px] text-muted-foreground" dir="ltr">{an.sku} · مخزن {an.warehouse}</span>
                </div>
                <div className="text-muted-foreground mt-0.5">{an.reason}</div>
              </div>
            ))}
            {!a.anomalies.length && <div className="text-center text-muted-foreground text-sm py-6">لا شذوذ ملحوظ.</div>}
          </div>
        </section>

        <section className="bg-card border rounded-2xl p-5">
          <h3 className="font-bold mb-3 flex items-center gap-2"><TrendingUp className="w-4 h-4 text-indigo-600" /> علاقة الرصيد بالحركة (Scatter)</h3>
          <div className="h-80">
            <ResponsiveContainer>
              <ScatterChart>
                <CartesianGrid />
                <XAxis type="number" dataKey="stock" name="الرصيد" />
                <YAxis type="number" dataKey="qtyOut" name="المنصرف" />
                <ZAxis type="number" dataKey="stockValue" range={[40, 400]} name="قيمة المخزون" />
                <Tooltip cursor={{ strokeDasharray: "3 3" }} formatter={(v: any) => nfInt.format(Number(v))} />
                <Scatter data={a.items.filter((i) => i.stock > 0 || i.qtyOut > 0).slice(0, 300)} fill="#6366f1" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Fast movers */}
      <section className="bg-card border rounded-2xl p-5">
        <h3 className="font-bold mb-3 flex items-center gap-2"><Zap className="w-4 h-4 text-emerald-600" /> أعلى 20 صنف سريع الحركة</h3>
        <div className="h-72">
          <ResponsiveContainer>
            <BarChart data={a.fastItems.slice(0, 20)} layout="vertical" margin={{ left: 100 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" />
              <YAxis type="category" dataKey="name" width={100} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: any) => nfInt.format(Number(v))} />
              <Bar dataKey="qtyOut" fill="#10b981" name="المنصرف" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
