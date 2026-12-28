/**
 * محرك تحليل أونكس المعزول (Onyx Isolated Analysis Engine)
 * ---------------------------------------------------------
 * دوال نقية بالكامل: كل النتائج تُحسب حصريًا من صفوف الملف المستورد
 * (Dataset) ولا تقرأ أي بيانات من قاعدة البيانات التشغيلية الحية.
 * أي رقم يظهر في شاشة أونكس مصدره هذا الملف فقط.
 */

export type OnyxRowKind = "products" | "stock" | "sales" | "purchases" | "customers";

export interface OnyxRow {
  kind: OnyxRowKind;
  sku?: string | null;
  name?: string | null;
  category?: string | null;
  warehouse?: string | null;
  customer?: string | null;
  supplier?: string | null;
  quantity?: number | null;
  price?: number | null;
  cost?: number | null;
  amount?: number | null;
  doc_date?: string | null;
}

const n = (v: unknown): number => {
  const x = Number(v ?? 0);
  return Number.isFinite(x) ? x : 0;
};
const key = (v: unknown): string => String(v ?? "").trim();

export interface OnyxKpi {
  label: string;
  value: number;
  unit?: "currency" | "count" | "qty" | "percent";
  hint?: string;
}

export interface OnyxAnalysis {
  rowsByKind: Record<OnyxRowKind, number>;
  kpis: OnyxKpi[];
  salesByMonth: { month: string; amount: number; qty: number }[];
  topItems: { sku: string; name: string; qty: number; amount: number }[];
  slowItems: { sku: string; name: string; qty: number; stock: number }[];
  inventory: {
    skus: number;
    totalQty: number;
    inventoryValue: number;
    zeroStock: number;
    negativeStock: number;
    topValue: { sku: string; name: string; qty: number; value: number }[];
  };
  purchasing: { supplier: string; amount: number; qty: number }[];
  customers: { customer: string; amount: number; orders: number }[];
  abc: { grade: "A" | "B" | "C"; skus: number; amount: number; share: number }[];
  recommendations: { title: string; detail: string; severity: "high" | "medium" | "low" }[];
  forecasts: { sku: string; name: string; monthlyAvg: number; stock: number; daysCover: number }[];
  alerts: { level: "critical" | "warning" | "info"; message: string }[];
  reports: { title: string; rows: { label: string; value: string }[] }[];
}

const EMPTY_KINDS: Record<OnyxRowKind, number> = {
  products: 0, stock: 0, sales: 0, purchases: 0, customers: 0,
};

/** التحليل الكامل لملف أونكس مستورد — لا مدخلات أخرى، لا مصادر أخرى. */
export function analyzeOnyxDataset(rows: readonly OnyxRow[]): OnyxAnalysis {
  const rowsByKind = { ...EMPTY_KINDS };
  for (const r of rows) rowsByKind[r.kind] = (rowsByKind[r.kind] ?? 0) + 1;

  const products = rows.filter((r) => r.kind === "products");
  const stock = rows.filter((r) => r.kind === "stock");
  const sales = rows.filter((r) => r.kind === "sales");
  const purchases = rows.filter((r) => r.kind === "purchases");
  const customerRows = rows.filter((r) => r.kind === "customers");

  // فهرس الأسماء/التكاليف من صفوف الأصناف داخل نفس الملف فقط.
  const nameBySku = new Map<string, string>();
  const costBySku = new Map<string, number>();
  const priceBySku = new Map<string, number>();
  for (const p of products) {
    const k = key(p.sku);
    if (!k) continue;
    if (p.name) nameBySku.set(k, String(p.name));
    if (p.cost != null) costBySku.set(k, n(p.cost));
    if (p.price != null) priceBySku.set(k, n(p.price));
  }

  // ---------- المخزون ----------
  const stockBySku = new Map<string, number>();
  for (const s of stock.length ? stock : products) {
    const k = key(s.sku);
    if (!k) continue;
    stockBySku.set(k, (stockBySku.get(k) ?? 0) + n(s.quantity));
  }
  let inventoryValue = 0;
  const valueRows: { sku: string; name: string; qty: number; value: number }[] = [];
  for (const [sku, qty] of stockBySku) {
    const unit = costBySku.get(sku) ?? priceBySku.get(sku) ?? 0;
    const value = qty * unit;
    inventoryValue += value;
    valueRows.push({ sku, name: nameBySku.get(sku) ?? "", qty, value });
  }
  valueRows.sort((a, b) => b.value - a.value);

  // ---------- المبيعات ----------
  const monthMap = new Map<string, { amount: number; qty: number }>();
  const saleBySku = new Map<string, { qty: number; amount: number }>();
  const custMap = new Map<string, { amount: number; orders: number }>();
  let salesAmount = 0;
  let salesQty = 0;
  for (const s of sales) {
    const qty = n(s.quantity);
    const amount = s.amount != null ? n(s.amount) : qty * n(s.price ?? priceBySku.get(key(s.sku)) ?? 0);
    salesAmount += amount;
    salesQty += qty;
    const m = String(s.doc_date ?? "").slice(0, 7) || "غير مؤرخ";
    const cur = monthMap.get(m) ?? { amount: 0, qty: 0 };
    monthMap.set(m, { amount: cur.amount + amount, qty: cur.qty + qty });
    const k = key(s.sku);
    if (k) {
      const prev = saleBySku.get(k) ?? { qty: 0, amount: 0 };
      saleBySku.set(k, { qty: prev.qty + qty, amount: prev.amount + amount });
    }
    const c = key(s.customer);
    if (c) {
      const pc = custMap.get(c) ?? { amount: 0, orders: 0 };
      custMap.set(c, { amount: pc.amount + amount, orders: pc.orders + 1 });
    }
  }
  for (const c of customerRows) {
    const name = key(c.customer) || key(c.name);
    if (!name) continue;
    if (!custMap.has(name)) custMap.set(name, { amount: n(c.amount), orders: 0 });
  }

  const salesByMonth = [...monthMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, v]) => ({ month, amount: Math.round(v.amount), qty: v.qty }));

  const topItems = [...saleBySku.entries()]
    .map(([sku, v]) => ({ sku, name: nameBySku.get(sku) ?? "", qty: v.qty, amount: Math.round(v.amount) }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 25);

  const slowItems = [...stockBySku.entries()]
    .filter(([sku, qty]) => qty > 0 && (saleBySku.get(sku)?.qty ?? 0) === 0)
    .map(([sku, qty]) => ({ sku, name: nameBySku.get(sku) ?? "", qty: 0, stock: qty }))
    .sort((a, b) => b.stock - a.stock)
    .slice(0, 25);

  // ---------- المشتريات ----------
  const supMap = new Map<string, { amount: number; qty: number }>();
  let purchaseAmount = 0;
  for (const p of purchases) {
    const qty = n(p.quantity);
    const amount = p.amount != null ? n(p.amount) : qty * n(p.cost ?? p.price ?? 0);
    purchaseAmount += amount;
    const s = key(p.supplier) || "غير محدد";
    const prev = supMap.get(s) ?? { amount: 0, qty: 0 };
    supMap.set(s, { amount: prev.amount + amount, qty: prev.qty + qty });
  }

  // ---------- ABC ----------
  const sortedSales = [...saleBySku.values()].map((v) => v.amount).sort((a, b) => b - a);
  const totalSalesAmt = sortedSales.reduce((a, b) => a + b, 0);
  const abcBuckets = { A: { skus: 0, amount: 0 }, B: { skus: 0, amount: 0 }, C: { skus: 0, amount: 0 } };
  let cum = 0;
  for (const amt of sortedSales) {
    cum += amt;
    const share = totalSalesAmt ? cum / totalSalesAmt : 0;
    const g = share <= 0.8 ? "A" : share <= 0.95 ? "B" : "C";
    abcBuckets[g].skus += 1;
    abcBuckets[g].amount += amt;
  }
  const abc = (["A", "B", "C"] as const).map((grade) => ({
    grade,
    skus: abcBuckets[grade].skus,
    amount: Math.round(abcBuckets[grade].amount),
    share: totalSalesAmt ? Math.round((abcBuckets[grade].amount / totalSalesAmt) * 100) : 0,
  }));

  // ---------- التنبؤات ----------
  const months = Math.max(1, salesByMonth.filter((m) => m.month !== "غير مؤرخ").length);
  const forecasts = [...saleBySku.entries()]
    .map(([sku, v]) => {
      const monthlyAvg = v.qty / months;
      const st = stockBySku.get(sku) ?? 0;
      const daysCover = monthlyAvg > 0 ? Math.round((st / monthlyAvg) * 30) : 9999;
      return { sku, name: nameBySku.get(sku) ?? "", monthlyAvg: Math.round(monthlyAvg * 10) / 10, stock: st, daysCover };
    })
    .sort((a, b) => a.daysCover - b.daysCover)
    .slice(0, 25);

  // ---------- التنبيهات ----------
  const alerts: OnyxAnalysis["alerts"] = [];
  const negative = [...stockBySku.values()].filter((q) => q < 0).length;
  const zero = [...stockBySku.values()].filter((q) => q === 0).length;
  if (negative) alerts.push({ level: "critical", message: `${negative} صنفًا برصيد سالب في الملف المستورد` });
  for (const f of forecasts.filter((f) => f.daysCover < 15 && f.monthlyAvg > 0).slice(0, 10)) {
    alerts.push({ level: "warning", message: `${f.name || f.sku}: تغطية ${f.daysCover} يومًا فقط بحسب الملف` });
  }
  if (slowItems.length) alerts.push({ level: "info", message: `${slowItems.length} صنفًا راكدًا بلا مبيعات في هذا الملف` });
  if (!sales.length) alerts.push({ level: "info", message: "الملف لا يحتوي صفوف مبيعات — التحليل يقتصر على المخزون والأصناف" });

  // ---------- التوصيات ----------
  const recommendations: OnyxAnalysis["recommendations"] = [];
  if (slowItems.length) {
    recommendations.push({
      title: "تصريف المخزون الراكد",
      detail: `أعلى صنف راكد: ${slowItems[0].name || slowItems[0].sku} برصيد ${slowItems[0].stock}. يُقترح عرض تصريف.`,
      severity: "high",
    });
  }
  const urgent = forecasts.filter((f) => f.daysCover < 15 && f.monthlyAvg > 0);
  if (urgent.length) {
    recommendations.push({
      title: "إعادة طلب عاجلة",
      detail: `${urgent.length} صنفًا تحت تغطية 15 يومًا — أبرزها ${urgent[0].name || urgent[0].sku}.`,
      severity: "high",
    });
  }
  if (abc[0].skus) {
    recommendations.push({
      title: "التركيز على الفئة A",
      detail: `${abc[0].skus} صنفًا يمثلون ${abc[0].share}% من مبيعات الملف — أعطها أولوية التوفر.`,
      severity: "medium",
    });
  }
  if (purchaseAmount && salesAmount && purchaseAmount > salesAmount) {
    recommendations.push({
      title: "المشتريات تفوق المبيعات",
      detail: "قيمة المشتريات في الملف أعلى من المبيعات — راجع خطة الشراء لتفادي تجميد السيولة.",
      severity: "medium",
    });
  }
  if (!recommendations.length) {
    recommendations.push({ title: "لا توصيات حرجة", detail: "لم يُظهر الملف مؤشرات خطر واضحة.", severity: "low" });
  }

  const grossMargin = salesAmount
    ? Math.round(((salesAmount - [...saleBySku.entries()].reduce((acc, [sku, v]) => acc + (costBySku.get(sku) ?? 0) * v.qty, 0)) / salesAmount) * 100)
    : 0;

  const kpis: OnyxKpi[] = [
    { label: "عدد الأصناف", value: nameBySku.size || stockBySku.size, unit: "count" },
    { label: "إجمالي المبيعات", value: Math.round(salesAmount), unit: "currency" },
    { label: "كميات المبيعات", value: salesQty, unit: "qty" },
    { label: "إجمالي المشتريات", value: Math.round(purchaseAmount), unit: "currency" },
    { label: "قيمة المخزون", value: Math.round(inventoryValue), unit: "currency" },
    { label: "هامش الربح التقديري", value: grossMargin, unit: "percent" },
    { label: "العملاء في الملف", value: custMap.size, unit: "count" },
    { label: "أصناف راكدة", value: slowItems.length, unit: "count" },
  ];

  const reports: OnyxAnalysis["reports"] = [
    {
      title: "تقرير المبيعات",
      rows: [
        { label: "إجمالي المبيعات", value: String(Math.round(salesAmount)) },
        { label: "عدد الأشهر المغطاة", value: String(salesByMonth.length) },
        { label: "أعلى صنف", value: topItems[0] ? `${topItems[0].name || topItems[0].sku}` : "—" },
      ],
    },
    {
      title: "تقرير المخزون",
      rows: [
        { label: "عدد الأصناف", value: String(stockBySku.size) },
        { label: "إجمالي الكميات", value: String([...stockBySku.values()].reduce((a, b) => a + b, 0)) },
        { label: "أصناف بصفر رصيد", value: String(zero) },
        { label: "أصناف برصيد سالب", value: String(negative) },
      ],
    },
    {
      title: "تقرير المشتريات والموردين",
      rows: [
        { label: "إجمالي المشتريات", value: String(Math.round(purchaseAmount)) },
        { label: "عدد الموردين", value: String(supMap.size) },
      ],
    },
    {
      title: "تقرير العملاء",
      rows: [
        { label: "عدد العملاء", value: String(custMap.size) },
        {
          label: "أعلى عميل",
          value: [...custMap.entries()].sort((a, b) => b[1].amount - a[1].amount)[0]?.[0] ?? "—",
        },
      ],
    },
  ];

  return {
    rowsByKind,
    kpis,
    salesByMonth,
    topItems,
    slowItems,
    inventory: {
      skus: stockBySku.size,
      totalQty: [...stockBySku.values()].reduce((a, b) => a + b, 0),
      inventoryValue: Math.round(inventoryValue),
      zeroStock: zero,
      negativeStock: negative,
      topValue: valueRows.slice(0, 25).map((v) => ({ ...v, value: Math.round(v.value) })),
    },
    purchasing: [...supMap.entries()]
      .map(([supplier, v]) => ({ supplier, amount: Math.round(v.amount), qty: v.qty }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 25),
    customers: [...custMap.entries()]
      .map(([customer, v]) => ({ customer, amount: Math.round(v.amount), orders: v.orders }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 25),
    abc,
    recommendations,
    forecasts,
    alerts,
    reports,
  };
}
