import { sanitizeRow } from "@/lib/csv-safe";
import { loadSheetEngine, safeAoaSheet, safeJsonSheet } from "@/lib/platform/sheets";

export interface OrderExcelItem {
  sku?: string | null;
  barcode?: string | null;
  productId?: string;
  name: string;
  unit: string;
  quantity: number;
  price: number;
  /** إجمالي السطر المثبَّت في اللقطة (يُقدَّم على أي حساب محلي). */
  lineTotal?: number | null;
}

export interface OrderExcelMeta {
  orderCode: string;
  fullName: string;
  /** رقم العميل التجاري كما في النظام المحاسبي. */
  customerCode?: string | null;
  /** البيان الكلي الشامل للفاتورة (يُكتب مرة واحدة في رأس الفاتورة). */
  statement?: string | null;
  shopName?: string | null;
  phone?: string | null;
  createdAt?: string | Date | null;
  total: number;
}


const COLUMNS = [
  "رقم الصنف", "اسم الصنف", "الوحدة", "المخزن", "الكمية", "ك.المجانيه", "السعر", "رقم الدفعة", "تاريخ الإنتهاء",
  "رقم المستفيد", "مركز التكلفة", "المشروع", "النشاط", "رقم عرض السعر", "الوحدة العددية", "الخصم1", "الخصم2", "الخصم3",
  "نوع الخصم(1-نسبة 2-مبلغ)", "حجز الكميات", "إلى تاريخ", "الكمية المحجوزة", "البيان", "الطول", "العرض", "الإرتفاع", "العدد",
];

// Exact Onyx Pro import template columns (26 columns, in order)
const ONYX_COLUMNS = [
  "رقم الصنف", "اسم الصنف", "الوحدة", "المخزن", "الكمية", "الكمية المجانية", "السعر",
  "رقم الدفعة", "تاريخ الانتهاء", "رقم التصنيف", "مركز التكلفة", "المشروع", "النشاط",
  "رقم عرض السعر", "الوحدة العددية", "الخصم1", "الخصم2",
  "نوع الخصم (1-نسبة، 2-مبلغ)", "حجز الكميات", "إلى تاريخ", "الكمية المحجوزة",
  "البيان", "الطول", "العرض", "الارتفاع", "العدد",
];

export interface OrderExcelOptions {
  /** الأسعار تُدرج للإدارة فقط — تصدير العميل يبقى بدون أسعار. */
  withPrices?: boolean;
}

/** العملة الافتراضية في تصدير أونكس برو (ريال محلي = 1). */
export const ONYX_DEFAULT_CURRENCY = 1;

/** البيان الكلي الشامل للفاتورة — يُستخدم في رأس الفاتورة فقط. */
export function orderStatement(meta: OrderExcelMeta): string {
  return (meta.statement || "").trim() || `طلب ${meta.orderCode} — ${meta.fullName}`;
}

/** رأس الطلب المعتمد لأونكس برو: رقم الطلب، رقم العميل، اسم العميل، البيان، العملة. */
export function buildOrderHeaderRows(meta: OrderExcelMeta): any[][] {
  return [
    ["رقم الطلب", meta.orderCode],
    ["رقم العميل", meta.customerCode || "-"],
    ["اسم العميل", meta.fullName],
    ["البيان", orderStatement(meta)],
    ["العملة", ONYX_DEFAULT_CURRENCY],
    ["اسم المحل", meta.shopName || "-"],
    ["الهاتف", meta.phone || "-"],
    ["التاريخ", new Date(meta.createdAt ?? Date.now()).toLocaleString("ar")],
    ["إجمالي الطلب", meta.total],
  ];
}



export async function buildOrderWorkbook(items: OrderExcelItem[], meta: OrderExcelMeta, opts: OrderExcelOptions = {}) {
  const XLSX = await loadSheetEngine();
  const wb = XLSX.utils.book_new();
  const withPrices = !!opts.withPrices;
  const headers = withPrices ? [...COLUMNS, "إجمالي الصنف"] : COLUMNS;
  // Fill ONLY: SKU (0), name (1), unit (2), warehouse=3 (3), quantity (4).
  // «البيان» يبقى فارغًا في صفوف الأصناف — البيان الكلي في رأس الفاتورة.
  const rows = items.map((i) => {
    const row: any[] = new Array(headers.length).fill("");
    row[0] = i.sku || i.barcode || i.productId || "";
    row[1] = i.name;
    row[2] = i.unit;
    row[3] = 3;
    row[4] = i.quantity;
    if (withPrices) {
      row[6] = Number(i.price ?? 0);
      row[headers.length - 1] = i.lineTotal != null ? Number(i.lineTotal) : Number(i.price ?? 0) * Number(i.quantity ?? 0);
    }
    return row;
  });
  const ws = safeAoaSheet(XLSX, [headers, ...rows]);
  ws["!cols"] = headers.map((c) => ({ wch: Math.max(12, Math.min(24, c.length + 6)) }));
  ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: headers.length - 1 } }) };
  XLSX.utils.book_append_sheet(wb, ws, "أصناف الطلب");


  const info: any[][] = buildOrderHeaderRows(meta);
  const infoWs = safeAoaSheet(XLSX, info);
  infoWs["!cols"] = [{ wch: 18 }, { wch: 34 }];
  XLSX.utils.book_append_sheet(wb, infoWs, "بيانات الطلب");
  return wb;
}

// Build a workbook that matches the Onyx Pro import template 1:1 (26 columns)
export async function buildOnyxProBlob(items: (OrderExcelItem & { categoryCode?: string | null })[], meta: OrderExcelMeta): Promise<Blob> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = "AlAmri";
  wb.created = new Date();
  wb.calcProperties = { fullCalcOnLoad: false } as any;
  const ws = wb.addWorksheet("Onyx Pro", { views: [{ rightToLeft: true }] });
  ws.addRow(ONYX_COLUMNS);
  for (const i of items) {
    const row: any[] = new Array(ONYX_COLUMNS.length).fill(null);
    row[0] = i.sku || i.barcode || i.productId || "";
    row[1] = i.name;
    row[2] = i.unit;
    row[3] = 3;
    row[4] = i.quantity;
    ws.addRow(sanitizeRow(row));
  }
  ws.columns.forEach((c, idx) => { c.width = Math.max(12, Math.min(24, (ONYX_COLUMNS[idx]?.length || 10) + 6)); });

  // ورقة رأس الطلب: رقم الطلب، اسم العميل، العملة = 1.
  const head = wb.addWorksheet("بيانات الطلب", { views: [{ rightToLeft: true }] });
  for (const r of buildOrderHeaderRows(meta)) head.addRow(sanitizeRow(r as any[]));
  head.columns.forEach((c, idx) => { c.width = idx === 0 ? 18 : 34; });

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export async function downloadOnyxProExcel(items: (OrderExcelItem & { categoryCode?: string | null })[], meta: OrderExcelMeta) {
  const blob = await buildOnyxProBlob(items, meta);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${meta.orderCode}-OnyxPro.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadOrderExcel(items: OrderExcelItem[], meta: OrderExcelMeta, opts: OrderExcelOptions = {}) {
  const XLSX = await loadSheetEngine();
  const wb = await buildOrderWorkbook(items, meta, opts);
  XLSX.writeFile(wb, `${meta.orderCode}.xlsx`);
}


export async function orderExcelFile(items: OrderExcelItem[], meta: OrderExcelMeta): Promise<File> {
  const XLSX = await loadSheetEngine();
  const wb = await buildOrderWorkbook(items, meta);
  const arr = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  return new File([arr], `${meta.orderCode}.xlsx`, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
