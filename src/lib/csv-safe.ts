/**
 * معالج CSV/Excel المركزي — المرحلة الأولى، أمر التنفيذ السادس.
 * ------------------------------------------------------------
 * الغرض: منع Formula Injection في كل صادرات النظام (CSV و Excel)
 * دون تغيير الأعمدة أو ترتيبها أو إتلاف النصوص العربية.
 *
 * القاعدة: أي قيمة نصية تبدأ — بعد إزالة المسافات — بأحد الرموز
 * `=` `+` `-` `@` (أو TAB / CR التي تستخدمها بعض النسخ لتجاوز الحماية)
 * تُسبق بعلامة اقتباس أحادية `'` فيقرأها Excel كنص لا كصيغة.
 *
 * القيم الرقمية الحقيقية (number/bigint) والتواريخ والقيم المنطقية
 * لا تُمس إطلاقًا.
 */

/** الرموز التي تُفعّل تفسير الخلية كصيغة في Excel / LibreOffice / Sheets */
const FORMULA_TRIGGERS = ["=", "+", "-", "@", "\t", "\r"];

/** نص يمثل رقمًا حقيقيًا (بما فيه السالب والعشري والأسي) — لا يُهرَّب */
const NUMERIC_RE = /^[+-]?(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?$/;

/** تاريخ/وقت ISO أو صيغة رقمية شائعة — لا يُهرَّب */
const DATEISH_RE = /^[+-]?\d{1,4}[-/]\d{1,2}([-/]\d{1,4})?([ T][\d:.]+Z?)?$/;

/**
 * تهريب قيمة واحدة قبل كتابتها في خلية CSV أو Excel.
 * يُرجع القيمة كما هي إن كانت آمنة.
 */
export function sanitizeCell(value: unknown): unknown {
  if (value == null) return value;
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") return value;
  if (value instanceof Date) return value;

  const s = typeof value === "string" ? value : String(value);
  if (s.length === 0) return s;

  const trimmed = s.replace(/^[\s\u00A0\u200E\u200F]+/, "");
  if (trimmed.length === 0) return s;

  const first = trimmed[0]!;
  if (!FORMULA_TRIGGERS.includes(first)) return s;

  // أرقام سالبة/موجبة حقيقية وتواريخ تبقى كما هي
  if (NUMERIC_RE.test(trimmed) || DATEISH_RE.test(trimmed)) return s;

  return `'${s}`;
}

/** تهريب صف كامل (مصفوفة خلايا) */
export function sanitizeRow(row: readonly unknown[]): unknown[] {
  return row.map(sanitizeCell);
}

/** تهريب كائن صف (مفتاح → قيمة) — المفاتيح تُهرَّب أيضًا لأنها تصبح رؤوس أعمدة */
export function sanitizeRecord<T extends Record<string, unknown>>(row: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) out[k] = sanitizeCell(v);
  return out;
}

/** تهريب مصفوفة كائنات (للاستخدام مع XLSX.utils.json_to_sheet) */
export function sanitizeRecords<T extends Record<string, unknown>>(rows: readonly T[]): Record<string, unknown>[] {
  return rows.map(sanitizeRecord);
}

/** تهريب مصفوفة صفوف (للاستخدام مع XLSX.utils.aoa_to_sheet / ExcelJS addRow) */
export function sanitizeRows(rows: readonly (readonly unknown[])[]): unknown[][] {
  return rows.map(sanitizeRow);
}

/**
 * تغليف خلية CSV: تهريب الصيغة أولًا ثم تغليف الاقتباسات والفواصل والأسطر.
 * يحافظ على النص العربي كما هو تمامًا.
 */
export function csvCell(value: unknown): string {
  const safe = sanitizeCell(value);
  const s = safe == null ? "" : String(safe);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export interface CsvOptions {
  /** إضافة BOM لضمان قراءة العربية في Excel (افتراضي: مفعل) */
  bom?: boolean;
  /** فاصل الأسطر (افتراضي: \n) */
  eol?: string;
}

/** بناء نص CSV كامل من رؤوس وصفوف — المصدر الوحيد لتوليد CSV في النظام */
export function buildCsv(
  headers: readonly string[],
  rows: readonly (readonly unknown[])[],
  opts: CsvOptions = {},
): string {
  const eol = opts.eol ?? "\n";
  const bom = opts.bom !== false ? "\uFEFF" : "";
  const lines = [
    headers.map(csvCell).join(","),
    ...rows.map((r) => r.map(csvCell).join(",")),
  ];
  return bom + lines.join(eol);
}

/** بناء CSV من مصفوفة كائنات، بترتيب أعمدة صريح */
export function buildCsvFromRecords(
  headers: readonly string[],
  rows: readonly Record<string, unknown>[],
  opts: CsvOptions = {},
): string {
  return buildCsv(headers, rows.map((r) => headers.map((h) => r[h])), opts);
}

/** تنزيل CSV في المتصفح عبر المسار الآمن الموحد */
export function downloadCsv(filename: string, csv: string): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
