/**
 * المرحلة 2 — مصدر الحقيقة الموحّد (SSOT)، عزل بيئة أونكس، وسلامة البيانات
 * ==========================================================================
 * وحدة واحدة تُعرّف:
 *   • المسارين المعزولين: تشغيلي (Live DB) وتحليلي (Onyx / ai_*).
 *   • المفاتيح التجارية القياسية (item_code / customer_code / supplier_code).
 *   • التطبيع الإجباري للمفتاح مع حفظ الأصفار البادئة ومنع التحويل الرقمي.
 *   • السلامة الزمنية (منع بيانات مستقبلية) وسياسات تعارض القيم.
 *   • قاعدة عدم الحذف عند غياب السجل إلا لمجموعة بيانات كاملة صريحة.
 *   • تثبيت إصدار الـ Profile مع الدفعة لضمان ثبات النتائج التاريخية.
 * لا يوجد محرك مطابقة ثانٍ: التطبيع يفوَّض إلى match-key.ts.
 */
import { cleanKeyValue, looseMatchKey, normalizeMatchKey } from "./match-key";

/** المسار (Lane): تشغيلي = بيانات حية، تحليلي = لقطات أونكس والذكاء. */
export type DataLane = "operational" | "analytical";

/** الكيان القياسي ومفتاحه التجاري. */
export type SsotEntity = "item" | "customer" | "supplier" | "cashier" | "category" | "order";

export interface SsotTableDef {
  lane: DataLane;
  entity: SsotEntity | null;
  /** اسم عمود المفتاح التجاري داخل هذا الجدول (إن وجد). */
  businessKey: string | null;
  /** الجدول يمثل مجموعة بيانات كاملة (Full Dataset) يجوز معه حذف المفقود. */
  fullDataset?: boolean;
}

/** سجل الجداول المعتمد — أي جدول غير مسجَّل يُرفض الكتابة إليه عبر المحرك. */
export const SSOT_TABLES: Readonly<Record<string, SsotTableDef>> = Object.freeze({
  // ---- المسار التشغيلي (مصدر الحقيقة للبيع والطلبات) ----
  products: { lane: "operational", entity: "item", businessKey: "sku" },
  product_prices: { lane: "operational", entity: "item", businessKey: null },
  categories: { lane: "operational", entity: "category", businessKey: "name" },
  profiles: { lane: "operational", entity: "customer", businessKey: "customer_code" },
  orders: { lane: "operational", entity: "order", businessKey: "order_code" },
  order_items: { lane: "operational", entity: "item", businessKey: null },
  // ---- المسار التحليلي (بيئة أونكس المعزولة) ----
  ai_products_snapshot: { lane: "analytical", entity: "item", businessKey: "sku" },
  ai_stock_snapshot: { lane: "analytical", entity: "item", businessKey: "sku" },
  ai_sales_snapshot: { lane: "analytical", entity: "item", businessKey: "sku" },
  ai_purchases_snapshot: { lane: "analytical", entity: "item", businessKey: "sku" },
  ai_stock_movements_snapshot: { lane: "analytical", entity: "item", businessKey: "sku" },
  ai_customers_snapshot: { lane: "analytical", entity: "customer", businessKey: "code" },
  ai_customer_receivables_snapshot: {
    lane: "analytical", entity: "customer", businessKey: "customer_code",
  },
  ai_supplier_obligations_snapshot: {
    lane: "analytical", entity: "supplier", businessKey: "supplier_code",
  },
  ai_cashiers_snapshot: { lane: "analytical", entity: "cashier", businessKey: "cashier_code" },
});

/** أعمدة المفاتيح التجارية القياسية أينما وردت (تُطبَّع إجباريًا قبل أي مطابقة). */
export const BUSINESS_KEY_COLUMNS: Readonly<Record<string, SsotEntity>> = Object.freeze({
  sku: "item",
  item_code: "item",
  barcode: "item",
  code: "customer",
  customer_code: "customer",
  supplier_code: "supplier",
  cashier_code: "cashier",
});

export class SsotViolationError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "SsotViolationError";
  }
}

export function laneOf(table: string): DataLane | null {
  return SSOT_TABLES[table]?.lane ?? null;
}

export const isAnalyticalTable = (table: string) => laneOf(table) === "analytical";
export const isOperationalTable = (table: string) => laneOf(table) === "operational";

/** مصادر البيانات المسموح لها بالكتابة في المسار التحليلي فقط. */
export const ANALYTICAL_ONLY_SOURCES = Object.freeze([
  "onyx",
  "onyx_pro",
  "onyx_ingest",
  "ai",
]);

/**
 * البوابة الإلزامية قبل أي كتابة: تمنع خلط البيانات التشغيلية بالتحليلية.
 * أونكس والذكاء الاصطناعي لا يكتبان مطلقًا في جداول التشغيل.
 */
export function assertWriteAllowed(table: string, source?: string | null): SsotTableDef {
  const def = SSOT_TABLES[table];
  if (!def)
    throw new SsotViolationError(
      "unregistered_table",
      `الجدول «${table}» غير مسجَّل في مصدر الحقيقة الموحّد؛ الكتابة مرفوضة.`,
    );
  const src = String(source ?? "").toLowerCase();
  if (src && ANALYTICAL_ONLY_SOURCES.includes(src) && def.lane !== "analytical")
    throw new SsotViolationError(
      "lane_violation",
      `مصدر «${src}» تحليلي معزول ولا يجوز أن يكتب في جدول تشغيلي (${table}).`,
    );
  return def;
}

/** تأكيد أن الجدول ينتمي لمسار محدد (يُستخدم في مسارات أونكس المباشرة). */
export function assertLane(table: string, lane: DataLane): void {
  const actual = laneOf(table);
  if (actual !== lane)
    throw new SsotViolationError(
      "lane_violation",
      `الجدول «${table}» لا ينتمي للمسار المطلوب (${lane}).`,
    );
}

// ---------------------------------------------------------------------------
// المفاتيح التجارية القياسية
// ---------------------------------------------------------------------------

/**
 * القيمة القياسية للمفتاح التجاري كما تُخزَّن:
 * تُحفظ نصًا دائمًا مع الأصفار البادئة، دون أي تحويل رقمي، وبلا مسافات زائدة.
 */
export function canonicalCode(value: unknown): string {
  if (value == null) return "";
  // منع التحويل التلقائي من String إلى Numeric: الأرقام العلمية/العشرية تُعاد كنص أصلي.
  const raw = typeof value === "number" ? numberToPlainString(value) : String(value);
  return cleanKeyValue(raw);
}

function numberToPlainString(n: number): string {
  if (!Number.isFinite(n)) return "";
  if (Number.isInteger(n)) return n.toFixed(0);
  return String(n);
}

export const canonicalItemCode = canonicalCode;
export const canonicalCustomerCode = canonicalCode;
export const canonicalSupplierCode = canonicalCode;

/** مفتاح المقارنة (غير مخزَّن) — نفس محرك المطابقة الوحيد. */
export const matchCode = (value: unknown) => normalizeMatchKey(canonicalCode(value));
/** مفتاح احتياطي متساهل (يتجاهل الأصفار البادئة والفواصل) للمطابقة الثانوية فقط. */
export const looseCode = (value: unknown) => looseMatchKey(canonicalCode(value));

/** تطبيع كل أعمدة المفاتيح التجارية داخل صف قبل الكتابة أو المطابقة. */
export function canonicalizeRow<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = { ...row };
  for (const col of Object.keys(BUSINESS_KEY_COLUMNS)) {
    if (!(col in out)) continue;
    const v = out[col];
    if (v == null || v === "") continue;
    out[col] = canonicalCode(v);
  }
  return out as T;
}

export const canonicalizeRows = <T extends Record<string, unknown>>(rows: readonly T[]): T[] =>
  rows.map(canonicalizeRow);

// ---------------------------------------------------------------------------
// السلامة الزمنية
// ---------------------------------------------------------------------------

export const DATE_COLUMNS = Object.freeze([
  "sale_date",
  "purchase_date",
  "movement_date",
  "snapshot_date",
  "due_date",
]);

export interface TemporalResult<T> {
  rows: T[];
  rejected: { row: number; reason: string; raw: T }[];
}

/**
 * يمنع دخول بيانات بتاريخ مستقبلي (تنبؤ ببيانات المستقبل / تضارب زمني).
 * تواريخ الاستحقاق (due_date) مستقبلية بطبيعتها فتُستثنى.
 */
export function enforceTemporalIntegrity<T extends Record<string, unknown>>(
  rows: readonly T[],
  now: Date = new Date(),
  dateCols: readonly string[] = DATE_COLUMNS.filter((c) => c !== "due_date"),
): TemporalResult<T> {
  const today = now.toISOString().slice(0, 10);
  const kept: T[] = [];
  const rejected: TemporalResult<T>["rejected"] = [];
  rows.forEach((r, i) => {
    const bad = dateCols.find((c) => {
      const v = r[c];
      if (v == null || v === "") return false;
      const s = String(v).slice(0, 10);
      return /^\d{4}-\d{2}-\d{2}$/.test(s) && s > today;
    });
    if (bad) rejected.push({ row: i, reason: `future_date:${bad}`, raw: r });
    else kept.push(r);
  });
  return { rows: kept, rejected };
}

// ---------------------------------------------------------------------------
// سياسات تعارض القيم وحذف المفقود
// ---------------------------------------------------------------------------

export type ConflictPolicy =
  | "auto_accept"
  | "existing_wins"
  | "incoming_wins"
  | "manual_review"
  | "reject_row";

export interface ConflictOutcome<T> {
  action: "write" | "keep" | "review" | "reject";
  value: T | null;
}

/** حسم تعارض قيمة واحدة بين سجل قائم وسجل وارد. */
export function resolveConflict<T>(
  policy: ConflictPolicy,
  existing: T | null | undefined,
  incoming: T | null | undefined,
): ConflictOutcome<T> {
  const same = JSON.stringify(existing ?? null) === JSON.stringify(incoming ?? null);
  if (same) return { action: "keep", value: (existing ?? null) as T | null };
  switch (policy) {
    case "auto_accept":
    case "incoming_wins":
      return { action: "write", value: (incoming ?? null) as T | null };
    case "existing_wins":
      return { action: "keep", value: (existing ?? null) as T | null };
    case "manual_review":
      return { action: "review", value: (existing ?? null) as T | null };
    case "reject_row":
      return { action: "reject", value: null };
  }
}

/**
 * غياب السجل من الملف لا يعني حذفه أو تصفيره،
 * إلا إذا صرّح الـ Profile أنه مجموعة بيانات كاملة وطلب المستخدم ذلك.
 */
export function shouldDeleteMissing(
  profile: { fullDataset?: boolean; targetTable?: string } | null | undefined,
  requested: boolean | undefined,
): boolean {
  if (!requested) return false;
  const declared = profile?.fullDataset ?? (profile?.targetTable ? SSOT_TABLES[profile.targetTable]?.fullDataset : false);
  return !!declared;
}

// ---------------------------------------------------------------------------
// ثبات النتائج التاريخية: تثبيت إصدار الـ Profile مع الدفعة
// ---------------------------------------------------------------------------

export interface PinnedProfile {
  profile_id: string;
  profile_name: string;
  version: number;
  source: string;
  target_table: string;
  matching_key: string[];
  merge_strategy: string;
  required_columns: string[];
  pinned_at: string;
}

/** لقطة غير قابلة للتغيير من تعريف القالب تُخزَّن مع الدفعة. */
export function pinProfile(
  template: {
    key: string;
    name: string;
    version: number;
    erpSource: string;
    targetTable: string;
    duplicatePolicy?: string;
    columns: { field: string; required?: boolean }[];
  },
  matchingKey: readonly string[],
  at: Date = new Date(),
): Readonly<PinnedProfile> {
  return Object.freeze({
    profile_id: template.key,
    profile_name: template.name,
    version: template.version,
    source: template.erpSource,
    target_table: template.targetTable,
    matching_key: [...matchingKey],
    merge_strategy: template.duplicatePolicy ?? "update",
    required_columns: template.columns.filter((c) => c.required).map((c) => c.field),
    pinned_at: at.toISOString(),
  });
}

/** الدفعة التاريخية تُقرأ دائمًا بإصدارها المثبَّت لا بالإصدار الحالي. */
export function effectiveProfile(
  pinned: PinnedProfile | null | undefined,
  current: { key: string; version: number },
): { profile_id: string; version: number; historical: boolean } {
  if (pinned) return { profile_id: pinned.profile_id, version: pinned.version, historical: true };
  return { profile_id: current.key, version: current.version, historical: false };
}
