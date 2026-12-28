/**
 * معاينة الاعتماد الحقيقية (Real Apply Preview)
 * ----------------------------------------------
 * تربط نتيجة المنطقة المؤقتة بقاعدة البيانات الفعلية قبل أي كتابة:
 * لكل صف نحدد هل هو **سجل جديد** أم **تحديث لسجل قائم**، ونستخرج القيم
 * القديمة والجديدة لكل حقل سيتغير فعلًا — بما في ذلك أسعار الفئات الثلاث
 * التي تُكتب في جدول `product_prices`.
 *
 * هذه الوحدة لا تكتب شيئًا إطلاقًا؛ قراءة فقط.
 */
import { supabase } from "@/integrations/supabase/client";
import { IMPORT_KEYS } from "@/lib/import-upsert";
import { officialLabel } from "./fields";
import { compositeKey, normalizeMatchKey } from "./match-key";
import type { SandboxResult } from "./sandbox";

export type PreviewAction = "insert" | "update" | "unchanged";

export interface PreviewFieldChange {
  field: string;
  label: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface PreviewRow {
  index: number;
  key: string;
  action: PreviewAction;
  /** كل الحقول بعد المطابقة (القيم التي ستُكتب) */
  values: Record<string, unknown>;
  /** الفروقات مقابل السجل القائم */
  changes: PreviewFieldChange[];
  warnings: string[];
}

export interface ImportPreview {
  table: string;
  keyCols: string[];
  fields: { field: string; label: string }[];
  rows: PreviewRow[];
  inserts: number;
  updates: number;
  unchanged: number;
  rejected: { row: number; reason: string; raw: Record<string, unknown> }[];
  /** تعذّر مقارنة القيم القديمة (مثلاً بسبب صلاحيات القراءة) */
  comparisonAvailable: boolean;
  notes: string[];
}

const PRICE_FIELDS: Record<string, string> = {
  price_wholesale_wholesale: "wholesale_wholesale",
  price_wholesale: "wholesale",
  price_retail: "retail",
};

const isEmpty = (v: unknown) => v == null || (typeof v === "string" && v.trim() === "");

const keyOf = (row: Record<string, unknown>, cols: readonly string[]) => compositeKey(row, cols);
const looseKeyOf = (row: Record<string, unknown>, cols: readonly string[]) =>
  compositeKey(row, cols, true);

function differs(a: unknown, b: unknown): boolean {
  if (isEmpty(a) && isEmpty(b)) return false;
  const na = Number(a), nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb) && String(a).trim() !== "" && String(b).trim() !== "") {
    return Math.abs(na - nb) >= 0.005;
  }
  return String(a ?? "").trim() !== String(b ?? "").trim();
}

/** بناء معاينة الاعتماد بمقارنة صفوف المنطقة المؤقتة بالسجلات القائمة فعلًا. */
export async function buildImportPreview(sandbox: SandboxResult): Promise<ImportPreview> {
  const table = sandbox.template.targetTable;
  const keyCols = IMPORT_KEYS[table]?.cols ?? sandbox.template.columns.filter((c) => c.required).map((c) => c.field);
  const rows = sandbox.rows as Record<string, unknown>[];

  const fieldSet = new Set<string>();
  for (const r of rows) for (const k of Object.keys(r)) if (!isEmpty(r[k])) fieldSet.add(k);
  const fields = [...fieldSet].map((f) => ({ field: f, label: officialLabel(f) }));

  const notes: string[] = [];
  let comparisonAvailable = true;
  const existing = new Map<string, Record<string, unknown>>();
  const existingPrices = new Map<string, Record<string, number>>();

  const looseExisting = new Map<string, Record<string, unknown>>();
  const looseAmbiguous = new Set<string>();

  const indexRecord = (rec: Record<string, unknown>) => {
    const k = keyOf(rec, keyCols);
    if (!existing.has(k)) existing.set(k, rec);
    const lk = looseKeyOf(rec, keyCols);
    if (looseExisting.has(lk) && looseExisting.get(lk) !== rec) looseAmbiguous.add(lk);
    else looseExisting.set(lk, rec);
  };

  if (rows.length && keyCols.length) {
    const primary = keyCols[0]!;
    const wanted = new Set(
      rows.map((r) => normalizeMatchKey(r[primary])).filter(Boolean),
    );
    // القيم كما وردت في الملف (نصًا) للاستعلام المباشر
    const values = [
      ...new Set(rows.map((r) => (r[primary] == null ? "" : String(r[primary]).trim())).filter(Boolean)),
    ];
    try {
      for (let i = 0; i < values.length; i += 500) {
        const { data, error } = await supabase
          .from(table as never)
          .select("*")
          .in(primary as never, values.slice(i, i + 500) as never);
        if (error) throw error;
        for (const rec of (data ?? []) as unknown as Record<string, unknown>[]) indexRecord(rec);
      }

      // احتياط شامل: مسافات خفية/أصفار بادئة/اختلاف حالة الأحرف في السجلات
      // القائمة لا تلتقطها المقارنة المباشرة — نمسح الجدول صفحيًا ونطابق بعد التطبيع.
      if (existing.size < wanted.size) {
        for (let page = 0; page < 40; page++) {
          const from = page * 1000;
          const { data, error } = await supabase
            .from(table as never)
            .select("*")
            .range(from, from + 999);
          if (error) throw error;
          const batch = (data ?? []) as unknown as Record<string, unknown>[];
          for (const rec of batch) indexRecord(rec);
          if (batch.length < 1000) break;
        }
      }

    } catch {
      comparisonAvailable = false;
      notes.push("تعذّر جلب السجلات القائمة للمقارنة — ستُعرض جميع الصفوف كقيم ستُكتب.");
    }


    // أسعار الفئات القائمة للأصناف
    if (comparisonAvailable && table === "products") {
      const ids = [...existing.values()].map((r) => r["id"]).filter(Boolean) as string[];
      if (ids.length) {
        try {
          const { data } = await supabase
            .from("product_prices")
            .select("product_id, tier, price")
            .in("product_id", ids);
          for (const p of (data ?? []) as unknown as { product_id: string; tier: string; price: number }[]) {
            const cur = existingPrices.get(p.product_id) ?? {};
            cur[p.tier] = Number(p.price);
            existingPrices.set(p.product_id, cur);
          }
        } catch {
          notes.push("تعذّر جلب أسعار الفئات الحالية للمقارنة.");
        }
      }
    }
  }

  const out: PreviewRow[] = rows.map((r, index) => {
    const key = keyOf(r, keyCols);
    const lk = looseKeyOf(r, keyCols);
    const prev = existing.get(key) ?? (looseAmbiguous.has(lk) ? undefined : looseExisting.get(lk));
    const warnings: string[] = [];
    const changes: PreviewFieldChange[] = [];
    if (!existing.get(key) && prev) {
      warnings.push("طوبق بعد تطبيع رقم الصنف (مسافات/أصفار بادئة)");
      // مواءمة المفتاح مع القيمة القائمة فعلًا في النظام حتى ينفّذ الاعتماد
      // تحديثًا للسجل نفسه ولا ينشئ سجلًا مكررًا.
      for (const c of keyCols) if (prev[c] != null) r[c] = prev[c];
    }

    if (prev) {
      const prices = existingPrices.get(String(prev["id"] ?? "")) ?? {};
      for (const [f, v] of Object.entries(r)) {
        if (isEmpty(v) || keyCols.includes(f)) continue;
        const tier = PRICE_FIELDS[f];
        const oldValue = tier ? prices[tier] : f === "category" ? undefined : prev[f];
        if (tier && oldValue === undefined) {
          changes.push({ field: f, label: officialLabel(f), oldValue: null, newValue: v });
          continue;
        }
        if (f === "category") {
          changes.push({ field: f, label: officialLabel(f), oldValue: null, newValue: v });
          continue;
        }
        if (differs(oldValue, v)) {
          changes.push({ field: f, label: officialLabel(f), oldValue: oldValue ?? null, newValue: v });
        }
      }
      if (prev["deleted_at"]) warnings.push("السجل محذوف منطقيًا في النظام");
    }

    const action: PreviewAction = !prev ? "insert" : changes.length ? "update" : "unchanged";
    return { index, key, action, values: r, changes, warnings };
  });

  return {
    table,
    keyCols,
    fields,
    rows: out,
    inserts: out.filter((r) => r.action === "insert").length,
    updates: out.filter((r) => r.action === "update").length,
    unchanged: out.filter((r) => r.action === "unchanged").length,
    rejected: sandbox.rejected,
    comparisonAvailable,
    notes,
  };
}
