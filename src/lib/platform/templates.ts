/**
 * مركز إدارة القوالب — المرحلة السابعة (بنود 4 و 10 و 11)
 * -------------------------------------------------------
 * قالب = تعريف مصدر ERP + الجدول الهدف + خريطة الأعمدة + سياسة الاستيراد.
 * القوالب المدمجة (Built-in) تعكس السلوك القائم حرفيًا (توافق كامل مع Onyx)،
 * والقوالب المخزّنة في `platform_templates` تُدار بإصدارات من مركز البيانات.
 */
import { supabase } from "@/integrations/supabase/client";
import type { DuplicatePolicy, ErpSource } from "@/lib/config/system-config";
import { coerceValue, matchHeaders, normalizeKey, officialLabel } from "./fields";

export type TemplateStatus = "draft" | "active" | "disabled" | "archived";
export type TemplateKind = "import" | "export";

export interface TemplateColumn {
  /** اسم العمود في النظام */
  field: string;
  /** العناوين المقبولة في الملف (تُطابَق بعد التطبيع) */
  aliases: string[];
  label: string;
  required?: boolean;
  kind?: "text" | "number" | "date";
}

export interface TemplateDef {
  key: string;
  version: number;
  name: string;
  description?: string;
  erpSource: ErpSource;
  kind: TemplateKind;
  targetTable: string;
  status: TemplateStatus;
  columns: TemplateColumn[];
  duplicatePolicy?: DuplicatePolicy;
  builtIn?: boolean;
  changelog?: string;
  createdAt?: string;
  updatedAt?: string;
  id?: string;
}

/**
 * تطبيع عنوان العمود — يفوَّض إلى قاموس الحقول الموحّد (المصدر الوحيد للحقيقة).
 */
export function normalizeHeader(s: unknown): string {
  return normalizeKey(s);
}


const col = (
  field: string,
  label: string,
  aliases: string[],
  extra: Partial<TemplateColumn> = {},
): TemplateColumn => ({ field, label, aliases, ...extra });

/**
 * القوالب المدمجة — أسماء عامة محايدة غير مرتبطة بأي برنامج محاسبي.
 * القوالب مجرد ملفات مساعدة: الاستيراد ينجح بدونها عبر الكشف التلقائي.
 */
export const BUILTIN_TEMPLATES: TemplateDef[] = [
  {
    key: "products.master",
    version: 1,
    name: "قالب الأصناف والأسعار",
    description: "استيراد الأصناف مع التصنيفات وأسعار الفئات الثلاث.",
    erpSource: "generic",
    kind: "import",
    targetTable: "products",
    status: "active",
    builtIn: true,
    duplicatePolicy: "update",
    columns: [
      col("sku", "رقم الصنف", ["sku", "رقمالصنف", "كودالصنف", "code"], { required: true }),
      col("name", "اسم الصنف", ["name", "اسمالصنف", "الصنف"], { required: true }),
      col("description", "الوصف", ["description", "الوصف"]),
      col("unit", "الوحدة", ["unit", "الوحده"]),
      col("stock", "الرصيد", ["stock", "الرصيد", "الكميه"], { kind: "number" }),
      col("barcode", "الباركود", ["barcode", "الباركود"]),
      col("category", "التصنيف", ["category", "التصنيف", "المجموعه"]),
      col("price_wholesale_wholesale", "السعر الأساسي", ["pricewholesalewholesale", "جملهالجمله"], { kind: "number" }),
      col("price_wholesale", "سعر الجملة", ["pricewholesale", "الجمله"], { kind: "number" }),
      col("price_retail", "سعر التجزئة", ["priceretail", "التجزئه", "قطاعي"], { kind: "number" }),
    ],
  },
  {
    // أرصدة المخزون تُحدَّث مباشرة على جدول الأصناف (المصدر الوحيد للمخزون).
    key: "onyx.stock",
    version: 2,
    name: "قالب أرصدة المخزون",
    description: "تحديث أرصدة الأصناف القائمة بمطابقة رقم الصنف (تحديث لا إنشاء مكرر).",
    erpSource: "generic",
    kind: "import",
    targetTable: "products",
    status: "active",
    builtIn: true,
    duplicatePolicy: "update",
    columns: [
      col("sku", "رقم الصنف", ["sku", "رقمالصنف", "كودالصنف", "code"], { required: true }),
      col("name", "اسم الصنف", ["name", "اسمالصنف", "الصنف"]),
      col("unit", "الوحدة", ["unit", "الوحده"]),
      col("stock", "الرصيد", ["stock", "الرصيد", "الكميه", "quantity", "الكميهالمتاحه", "رصيدالمخزون"], { kind: "number" }),
    ],
  },
  {
    // لقطة مخزون تفصيلية حسب المستودع (تحليلات الذكاء فقط) — تتطلب عمود المخزن.
    key: "onyx.stock.warehouse",
    version: 1,
    name: "قالب مخزون المستودعات (تحليلي)",
    erpSource: "generic",
    kind: "import",
    targetTable: "ai_stock_snapshot",
    status: "active",
    builtIn: true,
    duplicatePolicy: "update",
    columns: [
      col("sku", "رقم الصنف", ["sku", "رقمالصنف", "كودالصنف"], { required: true }),
      col("warehouse", "المخزن", ["warehouse", "المخزن"], { required: true }),
      col("quantity", "الكمية", ["quantity", "الكميه", "الرصيد"], { kind: "number" }),
      col("snapshot_date", "التاريخ", ["snapshotdate", "التاريخ"], { kind: "date" }),
    ],
  },
  {
    key: "onyx.movements",
    version: 1,
    name: "قالب حركة الأصناف",
    erpSource: "generic",
    kind: "import",
    targetTable: "ai_stock_movements_snapshot",
    status: "active",
    builtIn: true,
    duplicatePolicy: "update",
    columns: [
      col("sku", "رقم الصنف", ["sku", "رقمالصنف"], { required: true }),
      col("movement_date", "تاريخ الحركة", ["movementdate", "التاريخ"], { kind: "date" }),
      col("movement_type", "نوع الحركة", ["movementtype", "نوعالحركه", "البيان"]),
      col("qty_in", "وارد", ["qtyin", "وارد"], { kind: "number" }),
      col("qty_out", "منصرف", ["qtyout", "منصرف", "صادر"], { kind: "number" }),
      col("balance", "الرصيد", ["balance", "الرصيد"], { kind: "number" }),
      col("warehouse", "المخزن", ["warehouse", "المخزن"]),
      col("reference", "المرجع", ["reference", "المرجع", "رقمالمستند"]),
    ],
  },
  {
    key: "onyx.receivables",
    version: 1,
    name: "قالب حسابات العملاء",
    erpSource: "generic",
    kind: "import",
    targetTable: "ai_customer_receivables_snapshot",
    status: "active",
    builtIn: true,
    duplicatePolicy: "update",
    columns: [
      col("customer_code", "كود العميل", ["customercode", "كودالعميل"], { required: true }),
      col("customer_name", "اسم العميل", ["customername", "اسمالعميل"]),
      col("invoice_ref", "رقم الفاتورة", ["invoiceref", "رقمالفاتوره"]),
      col("due_date", "تاريخ الاستحقاق", ["duedate", "الاستحقاق"], { kind: "date" }),
      col("amount", "المبلغ", ["amount", "المبلغ", "الرصيد"], { kind: "number" }),
    ],
  },
  {
    key: "onyx.obligations",
    version: 1,
    name: "قالب حسابات الموردين",
    erpSource: "generic",
    kind: "import",
    targetTable: "ai_supplier_obligations_snapshot",
    status: "active",
    builtIn: true,
    duplicatePolicy: "update",
    columns: [
      col("supplier_code", "كود المورد", ["suppliercode", "كودالمورد"], { required: true }),
      col("supplier_name", "اسم المورد", ["suppliername", "اسمالمورد"]),
      col("invoice_ref", "رقم الفاتورة", ["invoiceref", "رقمالفاتوره"]),
      col("due_date", "تاريخ الاستحقاق", ["duedate", "الاستحقاق"], { kind: "date" }),
      col("amount", "المبلغ", ["amount", "المبلغ"], { kind: "number" }),
    ],
  },
  {
    key: "onyx.cashiers",
    version: 1,
    name: "قالب الصناديق",
    erpSource: "generic",
    kind: "import",
    targetTable: "ai_cashiers_snapshot",
    status: "active",
    builtIn: true,
    duplicatePolicy: "update",
    columns: [
      col("cashier_code", "كود الصندوق", ["cashiercode", "كودالصندوق"], { required: true }),
      col("cashier_name", "اسم الصندوق", ["cashiername", "اسمالصندوق"]),
      col("movement_date", "التاريخ", ["movementdate", "التاريخ"], { kind: "date" }),
      col("sent", "مرسل", ["sent", "مرسل"], { kind: "number" }),
      col("received", "مستلم", ["received", "مستلم"], { kind: "number" }),
      col("pending", "معلق", ["pending", "معلق"], { kind: "number" }),
      col("balance", "الرصيد", ["balance", "الرصيد"], { kind: "number" }),
      col("reference", "المرجع", ["reference", "المرجع"]),
    ],
  },
  {

    // بيانات العملاء تُحدَّث مباشرة على جدول العملاء — بالرقم التجاري لا المعرّف الداخلي.
    key: "customers.master",
    version: 1,
    name: "قالب بيانات العملاء",
    description: "استيراد/تصدير بيانات العملاء بالرقم التجاري (رقم العميل) دون أي معرّف داخلي.",
    erpSource: "generic",
    kind: "import",
    targetTable: "profiles",
    status: "active",
    builtIn: true,
    duplicatePolicy: "update",
    columns: [
      col("customer_code", "رقم العميل", ["customercode", "رقمالعميل", "كودالعميل"], { required: true }),
      col("full_name", "اسم العميل", ["customername", "اسمالعميل", "name"], { required: true }),
      col("account_no", "رقم الحساب", ["accountno", "رقمالحساب"]),
      col("customer_group", "المجموعة", ["group", "المجموعه"]),
      col("city", "المدينة", ["city", "المدينه"]),
      col("phone", "رقم التلفون", ["phone", "رقمالتلفون", "الجوال", "التلفون"]),
      col("suspended", "توقيف", ["suspended", "توقيف", "موقوف"]),
      col("last_deal_date", "تاريخ التعامل", ["lastdealdate", "تاريخالتعامل"], { kind: "date" }),
    ],
  },
];



export const TEMPLATE_STATUS_LABELS: Record<TemplateStatus, string> = {
  draft: "مسودة",
  active: "مفعّل",
  disabled: "معطّل",
  archived: "مؤرشف",
};

/** مطابقة عناوين الملف على أعمدة القالب. */
export function mapHeaders(
  template: TemplateDef,
  headers: readonly string[],
  learned?: Readonly<Record<string, string>>,
): { map: Record<string, string>; unmatched: string[]; missingRequired: string[] } {
  const allowed = template.columns.map((c) => c.field);
  const extraAliases: Record<string, string[]> = {};
  for (const c of template.columns) extraAliases[c.field] = [c.label, ...(c.aliases ?? [])];

  const { map, unmatched } = matchHeaders(headers, { allowed, extraAliases, learned });
  const used = new Set(Object.values(map));
  const missingRequired = template.columns
    .filter((c) => c.required && !used.has(c.field))
    .map((c) => c.field);
  return { map, unmatched, missingRequired };
}

/** تحويل صف من عناوين الملف إلى حقول النظام. */
export function applyTemplate(
  template: TemplateDef,
  row: Record<string, unknown>,
  map: Record<string, string>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [h, field] of Object.entries(map)) {
    const def = template.columns.find((c) => c.field === field);
    const v = row[h];
    if (def?.kind === "number" && v !== "" && v != null) {
      const n = Number(String(v).replace(/,/g, ""));
      out[field] = Number.isFinite(n) ? n : null;
      continue;
    }
    const coerced = def?.kind ? v : coerceValue(field, v);
    out[field] = typeof coerced === "string" ? coerced.trim() : coerced;
  }
  return out;
}

/** الاسم الرسمي الوحيد لأي حقل داخل قالب (يعتمد القاموس الموحّد أولًا). */
export function columnLabel(template: TemplateDef, field: string): string {
  return officialLabel(field) || template.columns.find((c) => c.field === field)?.label || field;
}

/** اختيار أفضل قالب مطابق لعناوين الملف. */
export function detectTemplate(
  templates: readonly TemplateDef[],
  headers: readonly string[],
  learned?: Readonly<Record<string, string>>,
): { template: TemplateDef; score: number } | null {
  let best: { template: TemplateDef; score: number } | null = null;
  for (const t of templates) {
    if (t.status !== "active" || t.kind !== "import") continue;
    const { map, missingRequired } = mapHeaders(t, headers, learned);
    if (missingRequired.length) continue;
    const score = Object.keys(map).length / Math.max(t.columns.length, 1);
    if (!best || score > best.score) best = { template: t, score };
  }
  return best;
}

/**
 * قالب تلقائي عند عدم مطابقة أي قالب: يُبنى من الأعمدة المطابقة في القاموس
 * الموحّد. القوالب مجرد ملفات مساعدة — الاستيراد ينجح بدونها.
 */
export function buildAutoTemplate(
  templates: readonly TemplateDef[],
  headers: readonly string[],
  learned?: Readonly<Record<string, string>>,
): TemplateDef | null {
  let best: { template: TemplateDef; matched: number } | null = null;
  for (const t of templates) {
    if (t.kind !== "import" || t.status === "archived") continue;
    const { map } = mapHeaders(t, headers, learned);
    const matched = new Set(Object.values(map)).size;
    if (matched === 0) continue;
    if (!best || matched > best.matched) best = { template: t, matched };
  }
  if (!best) return null;
  const t = best.template;
  const { map } = mapHeaders(t, headers, learned);
  const used = new Set(Object.values(map));
  const keyCols = new Set(t.columns.filter((c) => c.required).map((c) => c.field));
  // نُبقي الحقول المفتاحية إلزامية فقط إن كانت مطابَقة فعلًا
  return {
    ...t,
    key: `${t.key}.auto`,
    name: `كشف تلقائي حسب الأعمدة — ${t.name}`,
    builtIn: false,
    columns: t.columns.map((c) => ({
      ...c,
      required: !!c.required && (used.has(c.field) || keyCols.has(c.field)),
    })),
  };
}

// ---------------------------------------------------------------------------
// مستودع القوالب المخزّنة (إصدارات)
// ---------------------------------------------------------------------------

type Row = Record<string, any>;

const fromRow = (r: Row): TemplateDef => ({
  id: r.id,
  key: r.template_key,
  version: r.version,
  name: r.name,
  description: r.description ?? undefined,
  erpSource: (r.erp_source ?? "generic") as ErpSource,
  kind: (r.kind ?? "import") as TemplateKind,
  targetTable: r.target_table,
  status: (r.status ?? "draft") as TemplateStatus,
  columns: Array.isArray(r.columns) ? (r.columns as TemplateColumn[]) : [],
  duplicatePolicy: (r.options?.duplicatePolicy ?? undefined) as DuplicatePolicy | undefined,
  changelog: r.changelog ?? undefined,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export const templatesRepo = {
  async list(): Promise<TemplateDef[]> {
    const { data, error } = await supabase
      .from("platform_templates")
      .select("*")
      .order("template_key")
      .order("version", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(fromRow);
  },

  /** كل القوالب المتاحة للاستخدام: المدمجة + المخزّنة (أحدث إصدار مفعّل). */
  async effective(): Promise<TemplateDef[]> {
    let stored: TemplateDef[] = [];
    try {
      stored = await templatesRepo.list();
    } catch {
      stored = [];
    }
    const latest = new Map<string, TemplateDef>();
    for (const t of stored) {
      const cur = latest.get(t.key);
      if (!cur || t.version > cur.version) latest.set(t.key, t);
    }
    const out = [...BUILTIN_TEMPLATES];
    for (const t of latest.values()) {
      const i = out.findIndex((b) => b.key === t.key);
      if (i >= 0) out[i] = t;
      else out.push(t);
    }
    return out;
  },

  async createVersion(t: Omit<TemplateDef, "version"> & { version?: number }, userId?: string | null) {
    const { data: existing } = await supabase
      .from("platform_templates")
      .select("version")
      .eq("template_key", t.key)
      .order("version", { ascending: false })
      .limit(1);
    const nextVersion = ((existing?.[0]?.version as number) ?? baseVersion(t.key)) + 1;
    const { error } = await supabase.from("platform_templates").insert({
      template_key: t.key,
      version: t.version ?? nextVersion,
      name: t.name,
      description: t.description ?? null,
      erp_source: t.erpSource,
      kind: t.kind,
      target_table: t.targetTable,
      status: t.status ?? "draft",
      columns: t.columns as unknown as any,
      options: { duplicatePolicy: t.duplicatePolicy ?? null } as unknown as any,
      changelog: t.changelog ?? null,
      created_by: userId ?? null,
    });
    if (error) throw error;
  },

  async setStatus(id: string, status: TemplateStatus) {
    const { error } = await supabase.from("platform_templates").update({ status }).eq("id", id);
    if (error) throw error;
  },

  async remove(id: string) {
    const { error } = await supabase.from("platform_templates").delete().eq("id", id);
    if (error) throw error;
  },
};

function baseVersion(key: string): number {
  return BUILTIN_TEMPLATES.find((b) => b.key === key)?.version ?? 0;
}
