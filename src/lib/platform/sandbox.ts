/**
 * منطقة الاستيراد المؤقتة (Import Sandbox) — المرحلة السابعة (بند 6)
 * ------------------------------------------------------------------
 * كل تحقق يجري هنا في الذاكرة قبل أي كتابة على قاعدة البيانات:
 * قراءة الملف → تطبيق القالب → تنقية أمنية → تحقق مفاتيح → سياسة التكرار →
 * تقرير جودة. لا كتابة إطلاقًا في هذه المرحلة.
 */
import { IMPORT_KEYS } from "@/lib/import-upsert";
import { sanitizeRows } from "./security";
import { buildQualityReport, type DataQualityReport } from "./quality";
import { evaluateDqs, type DqsVerdict } from "./dqs";
import { applyTemplate, mapHeaders, type TemplateDef } from "./templates";
import { officialLabel } from "./fields";
import { normalizeMatchKey } from "./match-key";
import type { DuplicatePolicy, ImportSecurityConfig } from "@/lib/config/system-config";

export interface SandboxRejection {
  row: number;
  reason: string;
  raw: Record<string, unknown>;
}

export interface SandboxResult {
  template: TemplateDef;
  headers: string[];
  headerMap: Record<string, string>;
  unmatchedHeaders: string[];
  missingRequired: string[];
  /** الصفوف الجاهزة للكتابة بعد كل السياسات */
  rows: Record<string, unknown>[];
  rejected: SandboxRejection[];
  duplicates: number;
  /** الصفوف المكررة التي تحتاج قرار المستخدم (سياسة ask) */
  pending: Record<string, unknown>[];
  policy: DuplicatePolicy;
  quality: DataQualityReport;
  /** قرار بوابة درجة الجودة */
  dqs: DqsVerdict;
  canApply: boolean;
  blockers: string[];
}

const isEmpty = (v: unknown) => v == null || (typeof v === "string" && v.trim() === "");

/** دمج صفين: القيم غير الفارغة في الصف الأحدث تعلو، والباقي يُحتفظ به. */
export function mergeRows(
  older: Record<string, unknown>,
  newer: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...older };
  for (const [k, v] of Object.entries(newer)) if (!isEmpty(v)) out[k] = v;
  return out;
}

/** تطبيق سياسة التكرار داخل الملف. */
export function applyDuplicatePolicy(
  rows: readonly Record<string, unknown>[],
  keyCols: readonly string[],
  policy: DuplicatePolicy,
): { rows: Record<string, unknown>[]; duplicates: number; pending: Record<string, unknown>[]; rejected: SandboxRejection[] } {
  if (!keyCols.length) return { rows: [...rows], duplicates: 0, pending: [], rejected: [] };
  const map = new Map<string, { row: Record<string, unknown>; index: number }>();
  const pending: Record<string, unknown>[] = [];
  const rejected: SandboxRejection[] = [];
  let duplicates = 0;

  rows.forEach((r, i) => {
    const k = keyCols.map((c) => normalizeMatchKey(r[c])).join("\u0001");
    const existing = map.get(k);
    if (!existing) {
      map.set(k, { row: r, index: i });
      return;
    }
    duplicates++;
    switch (policy) {
      case "ignore":
        break;
      case "update":
        map.set(k, { row: r, index: i });
        break;
      case "merge":
        map.set(k, { row: mergeRows(existing.row, r), index: existing.index });
        break;
      case "reject":
        rejected.push({ row: i, reason: "duplicate_rejected", raw: r });
        break;
      case "ask":
        pending.push(r);
        break;
    }
  });

  return { rows: [...map.values()].map((v) => v.row), duplicates, pending, rejected };
}

export interface SandboxOptions {
  template: TemplateDef;
  headers: string[];
  rawRows: Record<string, unknown>[];
  policy: DuplicatePolicy;
  security: ImportSecurityConfig;
  qualityMinScore: number;
  maxRows: number;
  /** ربط يدوي معتمد من واجهة المراجعة: عنوان العمود → الحقل الرسمي */
  mapping?: Readonly<Record<string, string>>;
  /** ربط متعلَّم سابقًا (مفتاح مُطبّع → حقل) */
  learned?: Readonly<Record<string, string>>;
}

/** التشغيل الكامل للمنطقة المؤقتة. */
export function runSandbox(opts: SandboxOptions): SandboxResult {
  const { template, headers, rawRows, policy, security, qualityMinScore, maxRows } = opts;
  const auto = mapHeaders(template, headers, opts.learned);
  const map = opts.mapping ? { ...opts.mapping } : auto.map;
  const usedFields = new Set(Object.values(map));
  const unmatched = headers.filter((h) => !map[h]);
  const missingRequired = template.columns
    .filter((c) => c.required && !usedFields.has(c.field))
    .map((c) => c.field);

  const mapped = rawRows.map((r) => applyTemplate(template, r, map));
  const sanitized = sanitizeRows(mapped, security);

  const rejected: SandboxRejection[] = [];
  const valid: Record<string, unknown>[] = [];
  const required = template.columns.filter((c) => c.required).map((c) => c.field);
  sanitized.forEach((r, i) => {
    const missing = required.filter((f) => isEmpty(r[f]));
    if (missing.length) rejected.push({ row: i, reason: `missing:${missing.join(",")}`, raw: r });
    else valid.push(r);
  });

  const keyCols = IMPORT_KEYS[template.targetTable]?.cols ?? required;
  const dedup = applyDuplicatePolicy(valid, keyCols, policy);
  rejected.push(...dedup.rejected);

  const quality = buildQualityReport({
    rows: rawRows,
    valid: dedup.rows,
    rejected: rejected.length,
    duplicates: dedup.duplicates,
    key: IMPORT_KEYS[template.targetTable] ?? null,
  });

  const blockers: string[] = [];
  if (missingRequired.length)
    blockers.push(`أعمدة إلزامية مفقودة: ${missingRequired.map(officialLabel).join("، ")}`);
  if (!dedup.rows.length) blockers.push("لا توجد صفوف صالحة للاستيراد.");
  if (rawRows.length > maxRows) blockers.push(`عدد الصفوف يتجاوز الحد (${maxRows}).`);
  if (quality.score < qualityMinScore) blockers.push(`درجة الجودة ${quality.score} أقل من الحد المطلوب ${qualityMinScore}.`);
  // بوابات DQS الرسمية (تُطبَّق أيضًا على الخادم قبل أي كتابة).
  const dqs = evaluateDqs(quality.score);
  if (!dqs.allowed) blockers.push(dqs.message);
  if (policy === "ask" && dedup.pending.length) blockers.push(`${dedup.pending.length} صف مكرر بانتظار قرارك.`);

  return {
    template,
    headers,
    headerMap: map,
    unmatchedHeaders: unmatched,
    missingRequired,
    rows: dedup.rows,
    rejected,
    duplicates: dedup.duplicates,
    pending: dedup.pending,
    policy,
    quality,
    dqs,
    canApply: blockers.length === 0,
    blockers,
  };
}
