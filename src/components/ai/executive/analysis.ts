/**
 * منطق التحليل التنفيذي (حسابات ABC/الدوران/التغطية) وأدوات العرض.
 * فُصل عن صفحة `/admin/ai/executive` في المرحلة السادسة (بند 6)
 * دون أي تغيير في المعادلات أو النتائج.
 *
 * ملاحظة (بند 5): استُبدلت مُنشئات `Intl` المحلية بأغلفة تستدعي
 * طبقة التنسيق المركزية `@/lib/format`، مع الحفاظ على نفس واجهة
 * الاستدعاء `.format(value)` في كل مواضع الاستخدام.
 */
import { formatDate, formatDateTime, formatInt, formatNumber, formatPercent } from "@/lib/format";

export const nfInt = { format: (n: number) => formatInt(n, "0") };
export const nfNum = { format: (n: number) => formatNumber(n, { max: 2, fallback: "0" }) };
export const nfPct = { format: (n: number) => formatPercent(n, { asRatio: true, fallback: "0%" }) };
export const dtFmt = { format: (d: Date | string | number) => formatDateTime(d) };
export const dFmt = { format: (d: Date | string | number) => formatDate(d) };

export const CHART = ["#6366f1", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#06b6d4", "#f43f5e", "#84cc16", "#eab308", "#3b82f6", "#14b8a6", "#a855f7"];

export type StockRow = { sku: string; warehouse: string | null; quantity: number };
export type MoveRow = { sku: string; warehouse: string | null; qty_in: number; qty_out: number; movement_date: string | null };
export type ProdRow = { sku: string; name: string | null; unit: string | null; category: string | null; price: number | null; cost: number | null };
export type BatchRow = { id: string; data_type: string; rows_count: number | null; created_at: string; source_kind: string | null; notes: string | null };

export type Velocity = "fast" | "medium" | "slow" | "dead";
export const VEL_LABEL: Record<Velocity, string> = { fast: "سريعة الحركة", medium: "متوسطة", slow: "بطيئة", dead: "راكدة" };
export const VEL_COLOR: Record<Velocity, string> = { fast: "#10b981", medium: "#6366f1", slow: "#f59e0b", dead: "#ef4444" };

export type Item = {
  sku: string; name: string; category: string; unit: string;
  price: number; cost: number;
  stock: number; stockValue: number;
  qtyIn: number; qtyOut: number; net: number;
  turnover: number; daysCover: number | null;
  velocity: Velocity;
  status: "critical" | "low" | "healthy" | "overstock" | "dead";
  warehouses: string[];
  topWarehouse: string;
  topWarehouseQty: number;
};

export type Rec = {
  id: string; priority: 1 | 2 | 3; title: string; detail: string;
  reason: string; confidence: number;
  affected: Array<{ sku: string; name: string; warehouse: string; metric: string }>;
};

export type Analysis = {
  periodDays: number;
  totals: {
    skus: number; warehouses: number; categories: number;
    totalUnits: number; totalValueCost: number; totalValuePrice: number;
    totalIn: number; totalOut: number; totalNet: number;
    activeSkus: number; deadSkus: number;
  };
  items: Item[];
  velocityCounts: Record<Velocity, number>;
  warehouseStats: Array<{ warehouse: string; skus: number; units: number; valueCost: number; qtyIn: number; qtyOut: number; turnover: number }>;
  categoryStats: Array<{ category: string; skus: number; units: number; valueCost: number; qtyOut: number; share: number }>;
  criticalItems: Item[];
  overstockItems: Item[];
  deadItems: Item[];
  fastItems: Item[];
  anomalies: Array<{ sku: string; name: string; warehouse: string; reason: string; zscore: number; qtyIn: number; qtyOut: number }>;
  forecasts: Array<{ sku: string; name: string; warehouse: string; horizon: string; predicted: string; daysCover: number | null; qtyOut: number; stock: number }>;
  recommendations: Rec[];
  monthlySeries: Array<{ month: string; qtyIn: number; qtyOut: number; net: number }>;
  hasTimeSeries: boolean;
};

// ============ FORMULAS (documented) ============
// dailyOut = qtyOut / periodDays
// daysCover = stock / dailyOut  (null if dailyOut = 0)
// turnover = qtyOut / max(stock, qtyOut/2)  (Inventory Turnover Ratio)
// velocity: fast if dailyOut>=5 or turnover>=3; medium if dailyOut>=1 or turnover>=1; slow otherwise; dead if qtyOut=0
// status: critical<7d, low<14d, overstock>120d, dead if qtyOut=0&stock>0
// anomaly z-score: (qtyOut - mean_qtyOut) / std_qtyOut  → flag when |z|>2 or supply/demand mismatch
export function classify(qtyOut: number, stock: number, periodDays: number) {
  const dailyOut = qtyOut / periodDays;
  const daysCover = dailyOut > 0 ? stock / dailyOut : null;
  const avgStock = Math.max(stock, (qtyOut > 0 ? qtyOut / 2 : 1));
  const turnover = qtyOut / avgStock;

  let velocity: Velocity = "dead";
  if (qtyOut <= 0) velocity = "dead";
  else if (dailyOut >= 5 || turnover >= 3) velocity = "fast";
  else if (dailyOut >= 1 || turnover >= 1) velocity = "medium";
  else velocity = "slow";

  let status: Item["status"] = "healthy";
  if (qtyOut <= 0 && stock > 0) status = "dead";
  else if (daysCover !== null && daysCover < 7) status = "critical";
  else if (daysCover !== null && daysCover < 14) status = "low";
  else if (daysCover !== null && daysCover > 120) status = "overstock";

  return { velocity, status, daysCover, turnover };
}

export function analyze(stock: StockRow[], moves: MoveRow[], products: ProdRow[], periodDays: number): Analysis {
  const prodMap = new Map(products.map((p) => [p.sku, p]));

  // stock: (sku, warehouse) → qty
  const stockBySku = new Map<string, { qty: number; whs: Map<string, number> }>();
  for (const s of stock) {
    const e = stockBySku.get(s.sku) ?? { qty: 0, whs: new Map() };
    const q = Number(s.quantity) || 0;
    e.qty += q;
    const wh = String(s.warehouse ?? "—");
    e.whs.set(wh, (e.whs.get(wh) ?? 0) + q);
    stockBySku.set(s.sku, e);
  }

  // moves: sku → aggregate, and (sku, warehouse) → aggregate for anomaly attribution
  const movesBySku = new Map<string, { in: number; out: number }>();
  const movesBySkuWh = new Map<string, { sku: string; wh: string; in: number; out: number }>();
  for (const m of moves) {
    const key = m.sku;
    const wh = String(m.warehouse ?? "—");
    const qi = Number(m.qty_in) || 0;
    const qo = Number(m.qty_out) || 0;
    const e = movesBySku.get(key) ?? { in: 0, out: 0 };
    e.in += qi; e.out += qo;
    movesBySku.set(key, e);
    const k2 = `${key}||${wh}`;
    const e2 = movesBySkuWh.get(k2) ?? { sku: key, wh, in: 0, out: 0 };
    e2.in += qi; e2.out += qo;
    movesBySkuWh.set(k2, e2);
  }

  const allSkus = new Set<string>([...stockBySku.keys(), ...movesBySku.keys(), ...products.map((p) => p.sku)]);
  const items: Item[] = [];
  const velocityCounts: Record<Velocity, number> = { fast: 0, medium: 0, slow: 0, dead: 0 };
  let totalUnits = 0, totalValueCost = 0, totalValuePrice = 0, totalIn = 0, totalOut = 0, activeSkus = 0, deadSkus = 0;

  for (const sku of allSkus) {
    const p = prodMap.get(sku);
    const st = stockBySku.get(sku) ?? { qty: 0, whs: new Map<string, number>() };
    const mv = movesBySku.get(sku) ?? { in: 0, out: 0 };
    const stockQ = st.qty;
    const cost = Number(p?.cost) || 0;
    const price = Number(p?.price) || 0;
    const { velocity, status, daysCover, turnover } = classify(mv.out, stockQ, periodDays);
    velocityCounts[velocity]++;
    if (mv.out > 0) activeSkus++;
    if (velocity === "dead" && stockQ > 0) deadSkus++;
    totalUnits += stockQ;
    totalValueCost += stockQ * cost;
    totalValuePrice += stockQ * price;
    totalIn += mv.in; totalOut += mv.out;
    const whEntries = Array.from(st.whs.entries()).sort((a, b) => b[1] - a[1]);
    const topWarehouse = whEntries[0]?.[0] ?? "—";
    const topWarehouseQty = whEntries[0]?.[1] ?? 0;
    items.push({
      sku, name: p?.name || sku, category: p?.category || "غير مصنف", unit: p?.unit || "—",
      price, cost, stock: stockQ, stockValue: stockQ * cost,
      qtyIn: mv.in, qtyOut: mv.out, net: mv.in - mv.out,
      turnover, daysCover, velocity, status,
      warehouses: whEntries.map((w) => w[0]),
      topWarehouse, topWarehouseQty,
    });
  }

  // Warehouse stats
  const whMap = new Map<string, { skus: Set<string>; units: number; valueCost: number; qtyIn: number; qtyOut: number }>();
  for (const s of stock) {
    const key = String(s.warehouse ?? "—");
    const e = whMap.get(key) ?? { skus: new Set(), units: 0, valueCost: 0, qtyIn: 0, qtyOut: 0 };
    e.skus.add(s.sku);
    e.units += Number(s.quantity) || 0;
    e.valueCost += (Number(s.quantity) || 0) * (Number(prodMap.get(s.sku)?.cost) || 0);
    whMap.set(key, e);
  }
  for (const m of moves) {
    const key = String(m.warehouse ?? "—");
    const e = whMap.get(key) ?? { skus: new Set(), units: 0, valueCost: 0, qtyIn: 0, qtyOut: 0 };
    e.qtyIn += Number(m.qty_in) || 0;
    e.qtyOut += Number(m.qty_out) || 0;
    whMap.set(key, e);
  }
  const warehouseStats = Array.from(whMap.entries()).map(([warehouse, e]) => ({
    warehouse, skus: e.skus.size, units: e.units, valueCost: e.valueCost,
    qtyIn: e.qtyIn, qtyOut: e.qtyOut,
    turnover: e.units > 0 ? e.qtyOut / e.units : 0,
  })).sort((a, b) => b.valueCost - a.valueCost);

  // Category stats
  const catMap = new Map<string, { skus: Set<string>; units: number; valueCost: number; qtyOut: number }>();
  for (const it of items) {
    const key = it.category;
    const e = catMap.get(key) ?? { skus: new Set(), units: 0, valueCost: 0, qtyOut: 0 };
    e.skus.add(it.sku); e.units += it.stock; e.valueCost += it.stockValue; e.qtyOut += it.qtyOut;
    catMap.set(key, e);
  }
  const catTotalValue = Array.from(catMap.values()).reduce((s, e) => s + e.valueCost, 0);
  const categoryStats = Array.from(catMap.entries()).map(([category, e]) => ({
    category, skus: e.skus.size, units: e.units, valueCost: e.valueCost, qtyOut: e.qtyOut,
    share: catTotalValue > 0 ? e.valueCost / catTotalValue : 0,
  })).sort((a, b) => b.valueCost - a.valueCost);

  const criticalItems = items.filter((i) => i.status === "critical" || i.status === "low").sort((a, b) => (a.daysCover ?? 0) - (b.daysCover ?? 0)).slice(0, 100);
  const overstockItems = items.filter((i) => i.status === "overstock").sort((a, b) => (b.daysCover ?? 0) - (a.daysCover ?? 0)).slice(0, 100);
  const deadItems = items.filter((i) => i.velocity === "dead" && i.stock > 0).sort((a, b) => b.stockValue - a.stockValue).slice(0, 100);
  const fastItems = items.filter((i) => i.velocity === "fast").sort((a, b) => b.qtyOut - a.qtyOut).slice(0, 100);

  // Anomalies at (sku, warehouse) resolution
  const activeMoves = Array.from(movesBySkuWh.values()).filter((m) => m.out > 0);
  const outs = activeMoves.map((m) => m.out);
  const mean = outs.reduce((s, v) => s + v, 0) / (outs.length || 1);
  const variance = outs.reduce((s, v) => s + (v - mean) ** 2, 0) / (outs.length || 1);
  const std = Math.sqrt(variance) || 1;
  const nameOf = (sku: string) => prodMap.get(sku)?.name || sku;
  const anomalies: Analysis["anomalies"] = [];
  for (const m of movesBySkuWh.values()) {
    const z = (m.out - mean) / std;
    let reason = "";
    if (z > 3) reason = `خروج غير طبيعي مرتفع جدًا (z=${z.toFixed(2)}) — أعلى من المتوسط بـ ${Math.round(m.out - mean)} وحدة`;
    else if (z > 2) reason = `خروج مرتفع ملحوظ (z=${z.toFixed(2)})`;
    else if (m.in === 0 && m.out > mean) reason = "استهلاك مرتفع دون توريد في الفترة";
    else if (m.in > 0 && m.out === 0) reason = "توريد بدون أي مبيعات في الفترة";
    if (reason) anomalies.push({ sku: m.sku, name: nameOf(m.sku), warehouse: m.wh, reason, zscore: z, qtyIn: m.in, qtyOut: m.out });
  }
  anomalies.sort((a, b) => Math.abs(b.zscore) - Math.abs(a.zscore));

  // Forecasts
  const forecasts: Analysis["forecasts"] = [];
  items.filter((i) => i.qtyOut > 0 && i.daysCover !== null && i.daysCover < 60)
    .sort((a, b) => (a.daysCover ?? 0) - (b.daysCover ?? 0))
    .slice(0, 40)
    .forEach((i) => {
      const d = i.daysCover ?? 0;
      const horizon = d < 7 ? "خلال 7 أيام" : d < 14 ? "خلال 14 يوم" : d < 30 ? "خلال شهر" : "خلال شهرين";
      forecasts.push({ sku: i.sku, name: i.name, warehouse: i.topWarehouse, horizon, predicted: "نفاد متوقع", daysCover: i.daysCover, qtyOut: i.qtyOut, stock: i.stock });
    });
  items.filter((i) => i.qtyIn > i.qtyOut * 2 && i.qtyIn > 20 && i.stock > 100)
    .sort((a, b) => (b.qtyIn - b.qtyOut) - (a.qtyIn - a.qtyOut))
    .slice(0, 15)
    .forEach((i) => forecasts.push({
      sku: i.sku, name: i.name, warehouse: i.topWarehouse, horizon: "الفترة القادمة",
      predicted: "تراكم متوقع", daysCover: i.daysCover, qtyOut: i.qtyOut, stock: i.stock,
    }));

  // Monthly time-series (only meaningful when moves span >1 month)
  const monthMap = new Map<string, { qtyIn: number; qtyOut: number }>();
  for (const m of moves) {
    if (!m.movement_date) continue;
    const mo = String(m.movement_date).slice(0, 7); // YYYY-MM
    const e = monthMap.get(mo) ?? { qtyIn: 0, qtyOut: 0 };
    e.qtyIn += Number(m.qty_in) || 0;
    e.qtyOut += Number(m.qty_out) || 0;
    monthMap.set(mo, e);
  }
  const monthlySeries = Array.from(monthMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, v]) => ({ month, qtyIn: v.qtyIn, qtyOut: v.qtyOut, net: v.qtyIn - v.qtyOut }));
  const hasTimeSeries = monthlySeries.length > 1;

  // Recommendations with concrete SKU + warehouse + metric attribution
  const recommendations: Rec[] = [];
  const criticalReal = criticalItems.filter((i) => i.status === "critical");
  if (criticalReal.length > 0) {
    recommendations.push({
      id: "reorder-critical",
      priority: 1,
      title: `إعادة طلب عاجل لـ ${criticalReal.length} صنف حرج`,
      detail: `أنشئ أمر شراء فوري. جميع هذه الأصناف أيام تغطيتها < 7 أيام حسب معدل الاستهلاك الحالي.`,
      reason: `المعادلة: daysCover = stock / (qtyOut/${periodDays}) < 7`,
      confidence: 0.95,
      affected: criticalReal.slice(0, 25).map((i) => ({
        sku: i.sku, name: i.name, warehouse: i.topWarehouse,
        metric: `رصيد ${nfInt.format(i.stock)} · منصرف ${nfInt.format(i.qtyOut)} · تغطية ${i.daysCover !== null ? Math.round(i.daysCover) : "—"} يوم`,
      })),
    });
  }
  if (deadItems.length > 0) {
    const deadValue = deadItems.reduce((s, i) => s + i.stockValue, 0);
    recommendations.push({
      id: "liquidate-dead",
      priority: 2,
      title: `تصفية ${deadItems.length} صنف راكد — قيمة مجمّدة ${nfInt.format(deadValue)}`,
      detail: `أصناف بمخزون قائم دون أي حركة خروج خلال الفترة. اطرح عروض تخفيض أو أعد التقييم.`,
      reason: "المعادلة: qtyOut = 0 مع stock > 0 خلال فترة التحليل",
      confidence: 0.85,
      affected: deadItems.slice(0, 25).map((i) => ({
        sku: i.sku, name: i.name, warehouse: i.topWarehouse,
        metric: `رصيد ${nfInt.format(i.stock)} · قيمة ${nfInt.format(i.stockValue)}`,
      })),
    });
  }
  if (overstockItems.length > 0) {
    recommendations.push({
      id: "reduce-overstock",
      priority: 2,
      title: `تقليل الشراء لـ ${overstockItems.length} صنف فائض`,
      detail: `أيام التغطية > 120 يوم. أوقف/خفّض أوامر الشراء المفتوحة.`,
      reason: "المعادلة: daysCover > 120 يوم",
      confidence: 0.8,
      affected: overstockItems.slice(0, 25).map((i) => ({
        sku: i.sku, name: i.name, warehouse: i.topWarehouse,
        metric: `رصيد ${nfInt.format(i.stock)} · تغطية ${Math.round(i.daysCover ?? 0)} يوم`,
      })),
    });
  }
  if (fastItems.length > 0) {
    recommendations.push({
      id: "boost-fast",
      priority: 3,
      title: `تأمين مخزون احتياطي لـ ${fastItems.length} صنف سريع الحركة`,
      detail: `هذه الأصناف تمثل معظم الحركة. حافظ على مخزون أمان يمنع نفادها.`,
      reason: "المعادلة: dailyOut ≥ 5 أو turnover ≥ 3",
      confidence: 0.9,
      affected: fastItems.slice(0, 20).map((i) => ({
        sku: i.sku, name: i.name, warehouse: i.topWarehouse,
        metric: `منصرف ${nfInt.format(i.qtyOut)} · دوران ${nfNum.format(i.turnover)}`,
      })),
    });
  }
  if (warehouseStats.length > 1) {
    const worst = warehouseStats.slice().sort((a, b) => a.turnover - b.turnover)[0];
    const best = warehouseStats.slice().sort((a, b) => b.turnover - a.turnover)[0];
    if (best && worst && best.warehouse !== worst.warehouse && best.turnover > 0) {
      recommendations.push({
        id: "rebalance-warehouses",
        priority: 2,
        title: `إعادة توزيع بين المخازن (${worst.warehouse} → ${best.warehouse})`,
        detail: `المخزن ${best.warehouse} دورانه ${nfNum.format(best.turnover)} مقابل ${nfNum.format(worst.turnover)} في المخزن ${worst.warehouse}. انقل الأصناف بطيئة الحركة إلى المخزن الأنشط.`,
        reason: "فجوة كبيرة في معدل دوران المخازن (qtyOut/units)",
        confidence: 0.7,
        affected: [
          { sku: "—", name: `المخزن الأنشط: ${best.warehouse}`, warehouse: best.warehouse, metric: `دوران ${nfNum.format(best.turnover)} · منصرف ${nfInt.format(best.qtyOut)}` },
          { sku: "—", name: `المخزن الأقل نشاطًا: ${worst.warehouse}`, warehouse: worst.warehouse, metric: `دوران ${nfNum.format(worst.turnover)} · منصرف ${nfInt.format(worst.qtyOut)}` },
        ],
      });
    }
  }
  if (anomalies.length > 0) {
    recommendations.push({
      id: "review-anomalies",
      priority: 3,
      title: `مراجعة ${anomalies.length} حركة شاذّة`,
      detail: `اكتُشفت أنماط غير طبيعية. راجعها للكشف عن أخطاء إدخال أو فرص حقيقية.`,
      reason: "z-score > 2 أو عدم تطابق التوريد مع الصرف",
      confidence: 0.65,
      affected: anomalies.slice(0, 20).map((a) => ({
        sku: a.sku, name: a.name, warehouse: a.warehouse,
        metric: a.reason,
      })),
    });
  }
  recommendations.sort((a, b) => a.priority - b.priority);

  return {
    periodDays,
    totals: {
      skus: allSkus.size, warehouses: whMap.size, categories: catMap.size,
      totalUnits, totalValueCost, totalValuePrice,
      totalIn, totalOut, totalNet: totalIn - totalOut,
      activeSkus, deadSkus,
    },
    items: items.sort((a, b) => b.stockValue - a.stockValue),
    velocityCounts, warehouseStats, categoryStats,
    criticalItems, overstockItems, deadItems, fastItems,
    anomalies: anomalies.slice(0, 50),
    forecasts, recommendations, monthlySeries, hasTimeSeries,
  };
}
