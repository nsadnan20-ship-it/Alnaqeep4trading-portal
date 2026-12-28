/**
 * مركز التصدير الموحّد — المرحلة السادسة (بند 4)
 * ----------------------------------------------
 * خدمة واحدة لتصدير أي تقرير إلى CSV / Excel / PDF / طباعة.
 *
 * قواعد ملزمة مطبّقة هنا:
 *  - كل الخلايا تمر عبر `sanitizeCell` (منع Formula Injection).
 *  - كل ملف يحمل ترويسة بيانات وصفية: اسم التقرير، الفترة، المصدر،
 *    تاريخ التصدير، ومنفّذ التصدير في التقارير الحساسة.
 *  - لا يُصدَّر أكثر من `MAX_CLIENT_ROWS` من المتصفح؛ فوقها يجب التوليد
 *    الخادمي أو التقسيم إلى صفحات.
 *  - ترتيب الأعمدة يُحدَّد من `columns` ولا يتغيّر ضمنيًا.
 */
import { loadSheetEngine, safeAoaSheet, safeJsonSheet } from "@/lib/platform/sheets";
import { buildCsv, downloadCsv, sanitizeCell } from "@/lib/csv-safe";
import { formatAmount, formatDate, formatDateTime, formatInt, formatNumber, formatPercent, fileStamp } from "@/lib/format";

/** الحد الأقصى للصفوف المسموح بتصديرها من المتصفح مباشرة. */
export const MAX_CLIENT_ROWS = 20_000;

export type ExportFormat = "csv" | "excel" | "pdf" | "print";

export type ColumnKind = "text" | "number" | "int" | "money" | "percent" | "date" | "datetime";

export interface ExportColumn<T = Record<string, unknown>> {
  /** مفتاح الحقل في الصف */
  key: string;
  /** عنوان العمود كما يظهر في الملف (لا يتغيّر دون توثيق) */
  header: string;
  kind?: ColumnKind;
  /** استخراج مخصص للقيمة */
  value?: (row: T) => unknown;
  width?: number;
}

export interface ExportMeta {
  /** معرّف التقرير في سجل التقارير */
  reportId: string;
  /** اسم التقرير المعروض */
  title: string;
  /** مصدر البيانات */
  source: string;
  /** الفترة المشمولة */
  period?: string;
  /** اسم منفّذ التصدير — إلزامي للتقارير الحساسة */
  actor?: string | null;
  /** هل التقرير حسّاس (مالي/عملاء/تدقيق) */
  sensitive?: boolean;
  /** ملاحظة جودة بيانات تُطبع مع الملف */
  dataQualityNote?: string | null;
}

export class ExportError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "ExportError";
    this.code = code;
  }
}

/** تحويل القيمة الخام إلى نص/رقم بحسب نوع العمود. */
export function projectValue<T extends Record<string, unknown>>(
  row: T,
  col: ExportColumn<T>,
  opts: { forDisplay?: boolean } = {},
): unknown {
  const raw = col.value ? col.value(row) : row[col.key];
  if (raw == null) return opts.forDisplay ? "" : null;
  switch (col.kind) {
    case "money":
      return opts.forDisplay ? formatAmount(raw, "") : Number(raw);
    case "number":
      return opts.forDisplay ? formatNumber(raw, { fallback: "" }) : Number(raw);
    case "int":
      return opts.forDisplay ? formatInt(raw, "") : Number(raw);
    case "percent":
      return opts.forDisplay ? formatPercent(raw, { fallback: "" }) : Number(raw);
    case "date":
      return formatDate(raw, "");
    case "datetime":
      return formatDateTime(raw, "");
    default:
      return raw;
  }
}

/** أسطر الترويسة الوصفية المرفقة بكل ملف مُصدَّر. */
export function metaLines(meta: ExportMeta, rowCount: number): string[][] {
  const lines: string[][] = [
    ["التقرير", meta.title],
    ["المصدر", meta.source],
    ["الفترة", meta.period ?? "كل الفترات"],
    ["تاريخ التصدير", formatDateTime(new Date())],
    ["عدد السجلات", formatInt(rowCount)],
  ];
  if (meta.sensitive) lines.push(["نفّذ التصدير", meta.actor || "غير معروف"]);
  if (meta.dataQualityNote) lines.push(["تنبيه جودة البيانات", meta.dataQualityNote]);
  return lines;
}

function assertExportable(rows: readonly unknown[], meta: ExportMeta): void {
  if (rows.length > MAX_CLIENT_ROWS) {
    throw new ExportError(
      "export_too_large",
      `عدد السجلات (${formatInt(rows.length)}) يتجاوز الحد المسموح للتصدير من المتصفح (${formatInt(MAX_CLIENT_ROWS)}). استخدم التصفية أو التصدير المجزّأ.`,
    );
  }
  if (meta.sensitive && !meta.actor) {
    throw new ExportError("export_actor_required", "التقارير الحساسة تتطلب تسجيل منفّذ التصدير.");
  }
}

function safeFileName(meta: ExportMeta, ext: string): string {
  const base = `${meta.title}-${fileStamp()}`.replace(/[\\/:*?"<>|]+/g, "-");
  return `${base}.${ext}`;
}

/** بناء مصفوفة الصفوف (AOA) المُنسّقة والمنقّاة. */
export function buildMatrix<T extends Record<string, unknown>>(
  rows: readonly T[],
  columns: readonly ExportColumn<T>[],
  opts: { forDisplay?: boolean } = {},
): unknown[][] {
  return rows.map((r) => columns.map((c) => sanitizeCell(projectValue(r, c, opts))));
}

/** تصدير CSV. */
export function exportCsv<T extends Record<string, unknown>>(
  rows: readonly T[],
  columns: readonly ExportColumn<T>[],
  meta: ExportMeta,
): void {
  assertExportable(rows, meta);
  const head = metaLines(meta, rows.length).map((l) => [l[0], l[1]] as unknown[]);
  const body = buildMatrix(rows, columns, { forDisplay: true });
  const csv =
    buildCsv(["#", "قيمة"], head) +
    "\n\n" +
    buildCsv(columns.map((c) => c.header), body, { bom: false });
  downloadCsv(safeFileName(meta, "csv"), csv);
}

/** تصدير Excel (ورقة بيانات + ورقة بيانات وصفية). */
export async function exportExcel<T extends Record<string, unknown>>(
  rows: readonly T[],
  columns: readonly ExportColumn<T>[],
  meta: ExportMeta,
): Promise<void> {
  assertExportable(rows, meta);
  const XLSX = await loadSheetEngine();
  const wb = XLSX.utils.book_new();
  const aoa: unknown[][] = [columns.map((c) => c.header), ...buildMatrix(rows, columns)];
  const ws = safeAoaSheet(XLSX, aoa);
  (ws as unknown as { "!cols"?: unknown[] })["!cols"] = columns.map((c) => ({ wch: c.width ?? 18 }));
  XLSX.utils.book_append_sheet(wb, ws, "البيانات");
  XLSX.utils.book_append_sheet(wb, safeAoaSheet(XLSX, metaLines(meta, rows.length)), "معلومات التقرير");
  XLSX.writeFile(wb, safeFileName(meta, "xlsx"));
}

/** تصدير عدة أوراق Excel في ملف واحد (للتقارير المركّبة). */
export async function exportExcelSheets(
  sheets: Array<{ name: string; rows: readonly Record<string, unknown>[]; columns: readonly ExportColumn<never>[] }>,
  meta: ExportMeta,
): Promise<void> {
  const total = sheets.reduce((s, x) => s + x.rows.length, 0);
  assertExportable(new Array(total), meta);
  const XLSX = await loadSheetEngine();
  const wb = XLSX.utils.book_new();
  for (const sh of sheets) {
    const cols = sh.columns as unknown as ExportColumn<Record<string, unknown>>[];
    const aoa: unknown[][] = [cols.map((c) => c.header), ...buildMatrix(sh.rows, cols)];
    XLSX.utils.book_append_sheet(wb, safeAoaSheet(XLSX, aoa), sh.name.slice(0, 31));
  }
  XLSX.utils.book_append_sheet(wb, safeAoaSheet(XLSX, metaLines(meta, total)), "معلومات التقرير");
  XLSX.writeFile(wb, safeFileName(meta, "xlsx"));
}

/** بناء صفحة HTML قابلة للطباعة/الحفظ كـ PDF (تدعم العربية RTL بالكامل). */
export function buildPrintableHtml<T extends Record<string, unknown>>(
  rows: readonly T[],
  columns: readonly ExportColumn<T>[],
  meta: ExportMeta,
): string {
  const esc = (v: unknown) =>
    String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const head = metaLines(meta, rows.length)
    .map(([k, v]) => `<div><span>${esc(k)}:</span> <b>${esc(v)}</b></div>`)
    .join("");
  const body = buildMatrix(rows, columns, { forDisplay: true })
    .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`)
    .join("");
  return `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8">
<title>${esc(meta.title)}</title>
<style>
body{font-family:system-ui,"Segoe UI",Tahoma,sans-serif;padding:24px;color:#111}
h1{font-size:20px;margin:0 0 6px}
.meta{display:grid;grid-template-columns:repeat(2,1fr);gap:4px 24px;font-size:12px;color:#444;margin-bottom:16px;border-bottom:1px solid #ddd;padding-bottom:12px}
table{width:100%;border-collapse:collapse;font-size:12px}
th,td{border:1px solid #ccc;padding:6px 8px;text-align:right;font-variant-numeric:tabular-nums}
th{background:#f3f4f6}
tbody tr:nth-child(even){background:#fafafa}
@media print{@page{size:A4 landscape;margin:12mm}}
</style></head><body>
<h1>${esc(meta.title)}</h1>
<div class="meta">${head}</div>
<table><thead><tr>${columns.map((c) => `<th>${esc(c.header)}</th>`).join("")}</tr></thead>
<tbody>${body || `<tr><td colspan="${columns.length}">لا توجد بيانات</td></tr>`}</tbody></table>
</body></html>`;
}

/** فتح نافذة الطباعة (تُستخدم أيضًا لحفظ PDF عبر متصفح المستخدم). */
export function exportPrint<T extends Record<string, unknown>>(
  rows: readonly T[],
  columns: readonly ExportColumn<T>[],
  meta: ExportMeta,
): void {
  assertExportable(rows, meta);
  if (typeof window === "undefined") return;
  const w = window.open("", "_blank", "width=1024,height=768");
  if (!w) throw new ExportError("popup_blocked", "المتصفح منع فتح نافذة الطباعة. اسمح بالنوافذ المنبثقة.");
  w.document.write(buildPrintableHtml(rows, columns, meta));
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 350);
}

/** تصدير PDF عبر jsPDF مع جدول عربي؛ يقع على الطباعة عند تعذّر الخط. */
export async function exportPdf<T extends Record<string, unknown>>(
  rows: readonly T[],
  columns: readonly ExportColumn<T>[],
  meta: ExportMeta,
): Promise<void> {
  assertExportable(rows, meta);
  try {
    const [{ default: JsPDF }, autoTableMod] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]);
    const autoTable = (autoTableMod as unknown as { default: (doc: unknown, o: unknown) => void }).default;
    const doc = new JsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    autoTable(doc, {
      head: [columns.map((c) => c.header)],
      body: buildMatrix(rows, columns, { forDisplay: true }).map((r) => r.map((c) => String(c ?? ""))),
      styles: { fontSize: 7, halign: "right" },
      headStyles: { fillColor: [31, 76, 58] },
      margin: { top: 64, right: 24, left: 24 },
      didDrawPage: () => {
        doc.setFontSize(11);
        doc.text(meta.title, 24, 30);
        doc.setFontSize(8);
        doc.text(
          metaLines(meta, rows.length).map(([k, v]) => `${k}: ${v}`).join("   |   "),
          24,
          46,
        );
      },
    });
    doc.save(safeFileName(meta, "pdf"));
  } catch {
    // الخطوط العربية داخل jsPDF قد لا تُحمَّل في كل البيئات: نستخدم الطباعة
    // كمسار بديل مضمون ينتج PDF صحيحًا عبر المتصفح.
    exportPrint(rows, columns, meta);
  }
}

/** نقطة الدخول الموحّدة: اختيار الصيغة. */
export async function runExport<T extends Record<string, unknown>>(
  format: ExportFormat,
  rows: readonly T[],
  columns: readonly ExportColumn<T>[],
  meta: ExportMeta,
): Promise<void> {
  switch (format) {
    case "csv":
      return exportCsv(rows, columns, meta);
    case "excel":
      return exportExcel(rows, columns, meta);
    case "print":
      return exportPrint(rows, columns, meta);
    case "pdf":
      return exportPdf(rows, columns, meta);
  }
}
