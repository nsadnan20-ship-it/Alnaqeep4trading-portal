import { loadSheetEngine } from "@/lib/platform/sheets";
import { assertLane, canonicalizeRows } from "@/lib/platform/ssot";

// Onyx Pro 8.2 Excel/CSV/PDF importer with fuzzy Arabic header detection.
// Isolated: consumers write ONLY to ai_* tables.

export type OnyxReportKind =
  | "sales_by_item"
  | "current_stock"
  | "stock_movements"
  | "purchases_by_item"
  | "items_master"
  | "supplier_obligations"
  | "customer_receivables"
  | "cashiers_movement";

export const KIND_LABEL: Record<OnyxReportKind, string> = {
  sales_by_item: "إجمالي المبيعات حسب الصنف",
  current_stock: "المخزون الحالي",
  stock_movements: "حركة المخزون",
  purchases_by_item: "إجمالي المشتريات حسب الصنف",
  items_master: "بيانات الأصناف",
  supplier_obligations: "أعمار ديون الموردين (الالتزامات القادمة)",
  customer_receivables: "أعمار ديون العملاء",
  cashiers_movement: "حركة الوسطاء والصرافين",
};

// Arabic/English header aliases per logical field.
const ALIASES: Record<string, string[]> = {
  sku: ["رقم الصنف", "كود الصنف", "رمز الصنف", "الكود", "code", "item code", "sku", "itemno", "item no"],
  name: ["اسم الصنف", "الصنف", "البيان", "الاسم", "name", "item name", "description"],
  unit: ["الوحدة", "وحدة", "unit"],
  category: ["التصنيف", "المجموعة", "الفئة", "category", "group"],
  price: ["سعر البيع", "السعر", "price", "sale price", "selling price"],
  cost: ["سعر التكلفة", "التكلفة", "cost", "avg cost"],
  quantity: ["الكمية", "كمية", "qty", "quantity"],
  balance: ["الرصيد", "المتوفر", "balance", "on hand", "stock"],
  warehouse: ["المخزن", "المستودع", "warehouse", "store"],
  date: ["التاريخ", "تاريخ", "date"],
  revenue: ["الصافي", "الإجمالي", "إجمالي المبيعات", "قيمة المبيعات", "المبلغ", "revenue", "total", "net", "amount"],
  total: ["الإجمالي", "إجمالي المشتريات", "قيمة المشتريات", "المبلغ", "total", "amount"],
  qty_in: ["الوارد", "وارد", "الداخل", "in", "qty in", "received"],
  qty_out: ["المنصرف", "منصرف", "الصادر", "المصروف", "out", "qty out", "issued"],
  movement_type: ["نوع الحركة", "الحركة", "type", "movement"],
  reference: ["المرجع", "رقم المستند", "المستند", "reference", "ref", "doc"],
  customer_code: ["كود العميل", "رقم العميل", "customer", "customer code"],
  supplier_code: ["كود المورد", "رقم المورد", "المورد", "supplier"],
  supplier_name: ["اسم المورد", "المورد", "supplier name"],
  invoice_ref: ["رقم الفاتورة", "الفاتورة", "invoice", "invoice no", "invoice number"],
  due_date: ["تاريخ الاستحقاق", "الاستحقاق", "due", "due date", "استحقاق"],
  amount: ["المبلغ", "القيمة", "amount", "value"],
  cashier_code: ["كود الصراف", "رقم الصراف", "كود الوسيط", "رقم الوسيط", "cashier", "broker", "cashier code"],
  cashier_name: ["اسم الصراف", "الصراف", "اسم الوسيط", "الوسيط", "cashier name", "broker name"],
  cashier_type: ["نوع الحساب", "نوع الصراف", "نوع الوسيط", "type"],
  sent: ["المرسل", "المرسلة", "مرسل", "sent", "outgoing"],
  received: ["المستلم", "المستلمة", "مستلم", "received", "incoming"],
  pending: ["المعلق", "المعلقة", "معلق", "قيد التحصيل", "pending"],
  variance: ["الفرق", "الفروقات", "variance", "difference"],
};

const REQUIRED: Record<OnyxReportKind, string[]> = {
  sales_by_item: ["sku"],
  current_stock: ["sku"],
  stock_movements: ["sku"],
  purchases_by_item: ["sku"],
  items_master: ["sku"],
  supplier_obligations: ["supplier_code"],
  customer_receivables: ["customer_code"],
  cashiers_movement: ["cashier_code"],
};

function normalize(s: any): string {
  return String(s ?? "")
    .replace(/[\u064B-\u065F\u0670]/g, "") // strip Arabic diacritics
    .replace(/[إأآا]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function matchHeader(header: string): string | null {
  const n = normalize(header);
  if (!n) return null;
  for (const [field, aliases] of Object.entries(ALIASES)) {
    for (const a of aliases) {
      const na = normalize(a);
      if (n === na || n.includes(na) || na.includes(n)) return field;
    }
  }
  return null;
}

// Detect header row by scanning first 15 rows for the row with most known headers.
function detectHeaderRow(aoa: any[][]): { headerIdx: number; map: Record<number, string> } {
  let bestIdx = 0;
  let bestMap: Record<number, string> = {};
  let bestCount = 0;
  const scanTo = Math.min(aoa.length, 15);
  for (let i = 0; i < scanTo; i++) {
    const row = aoa[i] || [];
    const map: Record<number, string> = {};
    let count = 0;
    for (let c = 0; c < row.length; c++) {
      const f = matchHeader(row[c]);
      if (f && !Object.values(map).includes(f)) {
        map[c] = f;
        count++;
      }
    }
    if (count > bestCount) {
      bestCount = count;
      bestIdx = i;
      bestMap = map;
    }
  }
  return { headerIdx: bestIdx, map: bestMap };
}

function toNum(v: any): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return v;
  const s = String(v).replace(/[,،\s]/g, "").replace(/[^\d.\-]/g, "");
  const n = Number(s);
  return isFinite(n) ? n : null;
}

function toDate(v: any): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number") {
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  const m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (m) {
    let [_, d, mo, y] = m as any;
    if (y.length === 2) y = "20" + y;
    const dt = new Date(`${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`);
    if (!isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  }
  const dt = new Date(s);
  return isNaN(dt.getTime()) ? null : dt.toISOString().slice(0, 10);
}

export interface ParseResult {
  kind: OnyxReportKind;
  headerRow: number;
  detectedColumns: Record<string, string>;
  totalRows: number;
  validRows: any[];
  errors: { row: number; reason: string }[];
  targetTable: string;
}

/** عزل بيئة أونكس: كل مخرجاته تحليلية (ai_*) ولا تلمس جداول التشغيل. */
export function onyxTarget(kind: OnyxReportKind): string {
  const t = TARGET_TABLE[kind];
  assertLane(t, "analytical");
  return t;
}

export const TARGET_TABLE: Record<OnyxReportKind, string> = {
  sales_by_item: "ai_sales_snapshot",
  current_stock: "ai_stock_snapshot",
  stock_movements: "ai_stock_movements_snapshot",
  purchases_by_item: "ai_purchases_snapshot",
  items_master: "ai_products_snapshot",
  supplier_obligations: "ai_supplier_obligations_snapshot",
  customer_receivables: "ai_customer_receivables_snapshot",
  cashiers_movement: "ai_cashiers_snapshot",
};

async function pdfToAoa(file: File): Promise<any[][]> {
  const pdfjs: any = await import("pdfjs-dist/build/pdf.mjs");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const buf = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  const rows: any[][] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    // Group items by their Y position (rounded) to reconstruct rows
    const byY: Record<string, { x: number; s: string }[]> = {};
    for (const it of content.items as any[]) {
      const y = Math.round((it.transform?.[5] ?? 0) * 2) / 2;
      const x = it.transform?.[4] ?? 0;
      const s = String(it.str ?? "").trim();
      if (!s) continue;
      (byY[y] ??= []).push({ x, s });
    }
    const ys = Object.keys(byY)
      .map(Number)
      .sort((a, b) => b - a); // top to bottom
    for (const y of ys) {
      const cells = byY[String(y)].sort((a, b) => b.x - a.x).map((c) => c.s); // RTL
      rows.push(cells);
    }
  }
  return rows;
}

export async function parseOnyxFile(file: File, kind: OnyxReportKind): Promise<ParseResult> {
  const name = (file.name || "").toLowerCase();
  const isPdf = name.endsWith(".pdf") || file.type === "application/pdf";
  let aoa: any[][];
  if (isPdf) {
    aoa = await pdfToAoa(file);
  } else {
    const XLSX = await loadSheetEngine();
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array", cellDates: true });
    const ws = wb.Sheets[wb.SheetNames[0]];
    aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true });
  }
  const { headerIdx, map } = detectHeaderRow(aoa);
  const required = REQUIRED[kind];
  const foundFields = new Set(Object.values(map));
  const missing = required.filter((r) => !foundFields.has(r));
  const detectedColumns: Record<string, string> = {};
  for (const [colIdx, field] of Object.entries(map)) {
    detectedColumns[field] = String(aoa[headerIdx]?.[Number(colIdx)] ?? "");
  }

  const errors: { row: number; reason: string }[] = [];
  const validRows: any[] = [];

  if (missing.length) {
    return {
      kind, headerRow: headerIdx, detectedColumns,
      totalRows: 0, validRows: [], targetTable: onyxTarget(kind),
      errors: [{ row: 0, reason: `أعمدة مطلوبة غير موجودة: ${missing.join(", ")}` }],
    };
  }

  const dataRows = aoa.slice(headerIdx + 1);
  const getField = (row: any[], field: string): any => {
    const idx = Object.entries(map).find(([, f]) => f === field)?.[0];
    return idx !== undefined ? row[Number(idx)] : null;
  };

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    if (!row || row.every((c) => c === null || c === "")) continue;
    const excelRow = headerIdx + 2 + i;

    // Primary key varies by kind
    const primaryField = kind === "supplier_obligations" ? "supplier_code"
      : kind === "customer_receivables" ? "customer_code"
      : kind === "cashiers_movement" ? "cashier_code"
      : "sku";
    const primaryVal = String(getField(row, primaryField) ?? "").trim();
    if (!primaryVal) {
      errors.push({ row: excelRow, reason: `${primaryField} فارغ` });
      continue;
    }

    try {
      let mapped: any = null;
      if (kind === "items_master") {
        mapped = {
          sku: primaryVal,
          name: getField(row, "name") ?? null,
          unit: getField(row, "unit") ?? null,
          category: getField(row, "category") ?? null,
          price: toNum(getField(row, "price")),
          cost: toNum(getField(row, "cost")),
        };
      } else if (kind === "current_stock") {
        mapped = {
          sku: primaryVal,
          warehouse: getField(row, "warehouse") ?? null,
          quantity: toNum(getField(row, "balance") ?? getField(row, "quantity")) ?? 0,
          snapshot_date: toDate(getField(row, "date")),
        };
      } else if (kind === "sales_by_item") {
        mapped = {
          sku: primaryVal,
          sale_date: toDate(getField(row, "date")) ?? new Date().toISOString().slice(0, 10),
          quantity: toNum(getField(row, "quantity")) ?? 0,
          revenue: toNum(getField(row, "revenue") ?? getField(row, "total")) ?? 0,
          customer_code: getField(row, "customer_code") ?? null,
        };
      } else if (kind === "purchases_by_item") {
        const qty = toNum(getField(row, "quantity")) ?? 0;
        const total = toNum(getField(row, "total") ?? getField(row, "revenue")) ?? 0;
        mapped = {
          sku: primaryVal,
          purchase_date: toDate(getField(row, "date")) ?? new Date().toISOString().slice(0, 10),
          quantity: qty,
          cost: toNum(getField(row, "cost")) ?? (qty > 0 ? total / qty : 0),
          total,
          supplier_code: getField(row, "supplier_code") ?? null,
        };
      } else if (kind === "stock_movements") {
        mapped = {
          sku: primaryVal,
          movement_date: toDate(getField(row, "date")),
          movement_type: getField(row, "movement_type") ?? null,
          qty_in: toNum(getField(row, "qty_in")) ?? 0,
          qty_out: toNum(getField(row, "qty_out")) ?? 0,
          balance: toNum(getField(row, "balance")),
          warehouse: getField(row, "warehouse") ?? null,
          reference: getField(row, "reference") ?? null,
        };
      } else if (kind === "supplier_obligations") {
        mapped = {
          supplier_code: primaryVal,
          supplier_name: getField(row, "supplier_name") ?? getField(row, "name") ?? null,
          invoice_ref: getField(row, "invoice_ref") ?? getField(row, "reference") ?? null,
          due_date: toDate(getField(row, "due_date") ?? getField(row, "date")),
          amount: toNum(getField(row, "amount") ?? getField(row, "total") ?? getField(row, "balance")) ?? 0,
          snapshot_date: new Date().toISOString().slice(0, 10),
        };
      } else if (kind === "customer_receivables") {
        mapped = {
          customer_code: primaryVal,
          customer_name: getField(row, "name") ?? null,
          invoice_ref: getField(row, "invoice_ref") ?? getField(row, "reference") ?? null,
          due_date: toDate(getField(row, "due_date") ?? getField(row, "date")),
          amount: toNum(getField(row, "amount") ?? getField(row, "total") ?? getField(row, "balance")) ?? 0,
          snapshot_date: new Date().toISOString().slice(0, 10),
        };
      } else if (kind === "cashiers_movement") {
        const sent = toNum(getField(row, "sent")) ?? 0;
        const received = toNum(getField(row, "received")) ?? 0;
        mapped = {
          cashier_code: primaryVal,
          cashier_name: getField(row, "cashier_name") ?? getField(row, "name") ?? null,
          cashier_type: (String(getField(row, "cashier_type") ?? "").toLowerCase().includes("وسيط") || String(getField(row, "cashier_type") ?? "").toLowerCase().includes("broker")) ? "broker" : "cashier",
          movement_date: toDate(getField(row, "date")),
          sent,
          received,
          pending: toNum(getField(row, "pending")) ?? 0,
          balance: toNum(getField(row, "balance")) ?? (received - sent),
          variance: toNum(getField(row, "variance")) ?? 0,
          reference: getField(row, "reference") ?? null,
          snapshot_date: new Date().toISOString().slice(0, 10),
        };
      }
      if (mapped) validRows.push(mapped);
    } catch (e: any) {
      errors.push({ row: excelRow, reason: e?.message || "خطأ في المعالجة" });
    }
  }

  return {
    kind,
    headerRow: headerIdx + 1,
    detectedColumns,
    totalRows: dataRows.filter((r) => r && !r.every((c) => c === null || c === "")).length,
    validRows,
    errors,
    targetTable: onyxTarget(kind),
  };
}
