/**
 * بوابة أوراق العمل الموحّدة — المرحلة الثامنة (بنود 1، 4، 7)
 * -----------------------------------------------------------
 * نقطة الوصول الوحيدة لمكتبة `xlsx` داخل التطبيق.
 *
 * لماذا هذه البوابة؟
 *  1. **توحيد المحرك**: كل قراءة/كتابة لملفات Excel تمر من هنا، فلا يبقى
 *     مسار استيراد أو تصدير موازٍ خارج المنصة (بند 1).
 *  2. **تقسيم الكود**: المكتبة تُحمَّل ديناميكيًا عند أول استخدام فقط،
 *     فلا تدخل الحزمة الأساسية للمتصفح (بند 4).
 *  3. **أمن الملفات**: كل ملف وارد يمر إجباريًا على `inspectFile`
 *     (الامتداد، MIME، الحجم، تجاوز المسار) قبل أي تحليل (بند 7).
 *  4. **تعقيم الخلايا**: كل خلية صادرة تمر على `sanitizeCell` لمنع حقن الصيغ.
 *
 * ملاحظة: لا تستورد "xlsx" مباشرة في أي ملف واجهة — استخدم هذه البوابة.
 */
import { sanitizeRecords, sanitizeRows as sanitizeAoa } from "@/lib/csv-safe";
import { inspectFile, type SecurityVerdict } from "./security";
import { resolveSystemConfig, DEFAULT_SYSTEM_CONFIG, type SystemConfig } from "@/lib/config/system-config";

export type SheetRecord = Record<string, unknown>;

export interface SheetSpec {
  /** اسم الورقة (يُقصّ إلى 31 حرفًا وفق حد Excel) */
  name: string;
  /** صفوف ككائنات (تُبنى من مفاتيحها) */
  rows?: readonly SheetRecord[];
  /** أو مصفوفة صفوف خام (AOA) */
  aoa?: readonly (readonly unknown[])[];
}

export class SheetSecurityError extends Error {
  readonly code = "file_rejected";
  readonly verdict: SecurityVerdict;
  constructor(verdict: SecurityVerdict) {
    super(verdict.issues.map((i) => i.message).join(" — ") || "الملف مرفوض");
    this.name = "SheetSecurityError";
    this.verdict = verdict;
  }
}

/** تحميل كسول للمكتبة — تُطلب مرة واحدة وتُخزَّن. */
let cached: typeof import("xlsx") | null = null;
export async function loadSheetEngine(): Promise<typeof import("xlsx")> {
  if (!cached) cached = await import("xlsx");
  return cached;
}

/**
 * فحص أمني إلزامي لأي ملف وارد.
 * @throws SheetSecurityError عند رفض الملف.
 */
export function assertFileAllowed(file: File, config: SystemConfig = DEFAULT_SYSTEM_CONFIG): SecurityVerdict {
  const verdict = inspectFile(file, config.import.security);
  if (!verdict.ok) throw new SheetSecurityError(verdict);
  return verdict;
}

/** الفحص الأمني باستخدام إعدادات النظام المحفوظة (غير متزامن). */
export async function assertFileAllowedAsync(file: File, rawConfig?: unknown): Promise<SecurityVerdict> {
  return assertFileAllowed(file, resolveSystemConfig(rawConfig));
}

async function readWorkbook(file: File, config?: SystemConfig) {
  assertFileAllowed(file, config ?? DEFAULT_SYSTEM_CONFIG);
  const XLSX = await loadSheetEngine();
  const buffer = await file.arrayBuffer();
  return XLSX.read(buffer, { type: "array" });
}

/** قراءة أول ورقة كصفوف كائنات. */
export async function readSheetRecords<T extends SheetRecord = SheetRecord>(
  file: File,
  opts: { sheet?: string; config?: SystemConfig } = {},
): Promise<T[]> {
  const XLSX = await loadSheetEngine();
  const wb = await readWorkbook(file, opts.config);
  const name = opts.sheet && wb.SheetNames.includes(opts.sheet) ? opts.sheet : wb.SheetNames[0];
  if (!name) return [];
  return XLSX.utils.sheet_to_json<T>(wb.Sheets[name]);
}

/** قراءة أول ورقة كمصفوفة صفوف خام (AOA) — للقوالب ذات الترويسة المخصّصة. */
export async function readSheetMatrix(
  file: File,
  opts: { sheet?: string; config?: SystemConfig } = {},
): Promise<unknown[][]> {
  const XLSX = await loadSheetEngine();
  const wb = await readWorkbook(file, opts.config);
  const name = opts.sheet && wb.SheetNames.includes(opts.sheet) ? opts.sheet : wb.SheetNames[0];
  if (!name) return [];
  return XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1 });
}

/** أسماء الأوراق داخل الملف (بعد الفحص الأمني). */
export async function readSheetNames(file: File, config?: SystemConfig): Promise<string[]> {
  const wb = await readWorkbook(file, config);
  return wb.SheetNames;
}

/** كتابة ملف Excel من ورقة واحدة أو أكثر — كل الخلايا مُعقَّمة. */
export async function writeSheetFile(sheets: readonly SheetSpec[], fileName: string): Promise<void> {
  const XLSX = await loadSheetEngine();
  const wb = XLSX.utils.book_new();
  for (const spec of sheets) {
    const ws = spec.aoa
      ? XLSX.utils.aoa_to_sheet(sanitizeAoa(spec.aoa) as unknown[][])
      : XLSX.utils.json_to_sheet(sanitizeRecords(spec.rows ?? []));
    XLSX.utils.book_append_sheet(wb, ws, (spec.name || "Sheet").slice(0, 31));
  }
  XLSX.writeFile(wb, fileName.endsWith(".xlsx") ? fileName : `${fileName}.xlsx`);
}

/** تحويل صفوف إلى نص CSV عبر نفس المحرك (مع التعقيم). */
export async function sheetToCsv(rows: readonly SheetRecord[]): Promise<string> {
  const XLSX = await loadSheetEngine();
  return XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(sanitizeRecords(rows)));
}

/**
 * مُعقِّمات الأوراق المرتبطة بمحرّك مُحمَّل مسبقًا — تُستخدم داخل الدوال التي
 * حمَّلت المحرك كسوليًا عبر `loadSheetEngine()`، فتمنع أي استيراد ساكن للمكتبة.
 */
export function safeAoaSheet(
  XLSX: typeof import("xlsx"),
  rows: readonly (readonly unknown[])[],
  opts?: import("xlsx").AOA2SheetOpts,
): import("xlsx").WorkSheet {
  return XLSX.utils.aoa_to_sheet(sanitizeAoa(rows) as unknown[][], opts);
}

export function safeJsonSheet(
  XLSX: typeof import("xlsx"),
  rows: readonly SheetRecord[],
  opts?: import("xlsx").JSON2SheetOpts,
): import("xlsx").WorkSheet {
  return XLSX.utils.json_to_sheet(sanitizeRecords(rows), opts);
}
