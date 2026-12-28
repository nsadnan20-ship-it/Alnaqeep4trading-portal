/**
 * سياسة أمن الملفات الموحّدة — المرحلة السابعة (بند 12)
 * ------------------------------------------------------
 * كل ملف يدخل النظام (استيراد يدوي، أونكس، أدوات الذكاء) يمر من هنا أولًا.
 * الفحوص: الامتداد، نوع MIME، الحجم، اسم الملف (Path Traversal)،
 * حقن الصيغ في الخلايا (Formula / CSV Injection)، وحد المعدل (Rate Limiting).
 */
import type { ImportSecurityConfig } from "@/lib/config/system-config";
import { sanitizeCell } from "@/lib/csv-safe";

export interface SecurityIssue {
  code:
    | "extension_not_allowed"
    | "mime_not_allowed"
    | "file_too_large"
    | "path_traversal"
    | "empty_file"
    | "rate_limited";
  message: string;
}

export interface SecurityVerdict {
  ok: boolean;
  issues: SecurityIssue[];
  /** اسم ملف آمن بعد التنقية */
  safeName: string;
  extension: string;
}

const TRAVERSAL = /(\.\.[/\\])|^[/\\]|^[a-zA-Z]:[/\\]|\0/;

/** تنقية اسم الملف من أي محاولة تجاوز مسار. */
export function sanitizeFileName(name: string): string {
  return (name || "file")
    .replace(/[\u0000-\u001f]/g, "")
    .replace(/[/\\]/g, "_")
    .replace(/\.{2,}/g, ".")
    .trim()
    .slice(0, 180);
}

export function extensionOf(name: string): string {
  const m = /\.([A-Za-z0-9]+)$/.exec(name || "");
  return m ? m[1].toLowerCase() : "";
}

/** فحص الملف مقابل سياسة الأمن المفعّلة. */
export function inspectFile(file: File, cfg: ImportSecurityConfig): SecurityVerdict {
  const issues: SecurityIssue[] = [];
  const rawName = file?.name ?? "";
  const safeName = sanitizeFileName(rawName);
  const extension = extensionOf(safeName);

  if (cfg.blockPathTraversal && TRAVERSAL.test(rawName)) {
    issues.push({ code: "path_traversal", message: "اسم الملف يحتوي على مسار غير مسموح." });
  }
  if (!extension || !cfg.allowedExtensions.includes(extension)) {
    issues.push({
      code: "extension_not_allowed",
      message: `امتداد غير مسموح (${extension || "بدون"}). المسموح: ${cfg.allowedExtensions.join("، ")}`,
    });
  }
  if (cfg.allowedMimeTypes.length && file.type && !cfg.allowedMimeTypes.includes(file.type)) {
    issues.push({ code: "mime_not_allowed", message: `نوع الملف غير مسموح (${file.type}).` });
  }
  if (!file.size) {
    issues.push({ code: "empty_file", message: "الملف فارغ." });
  }
  if (file.size > cfg.maxFileSizeMb * 1024 * 1024) {
    issues.push({
      code: "file_too_large",
      message: `حجم الملف يتجاوز الحد المسموح (${cfg.maxFileSizeMb} ميغابايت).`,
    });
  }

  return { ok: issues.length === 0, issues, safeName, extension };
}

/** تنقية كل خلايا الصفوف من حقن الصيغ قبل أي كتابة أو عرض. */
export function sanitizeRows<T extends Record<string, unknown>>(
  rows: readonly T[],
  cfg: ImportSecurityConfig,
): T[] {
  if (!cfg.blockFormulaInjection) return rows as T[];
  return rows.map((r) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(r)) {
      out[k] = typeof v === "string" ? sanitizeCell(v) : v;
    }
    return out as T;
  });
}

// ---------------------------------------------------------------------------
// حد المعدل (نافذة منزلقة في الذاكرة لكل جلسة متصفح)
// ---------------------------------------------------------------------------

const hits: number[] = [];

export function checkRateLimit(cfg: ImportSecurityConfig): SecurityIssue | null {
  const now = Date.now();
  const windowMs = cfg.rateLimitWindowMinutes * 60_000;
  while (hits.length && now - hits[0] > windowMs) hits.shift();
  if (hits.length >= cfg.rateLimitPerWindow) {
    return {
      code: "rate_limited",
      message: `تم تجاوز الحد المسموح (${cfg.rateLimitPerWindow} عملية كل ${cfg.rateLimitWindowMinutes} دقيقة). حاول لاحقًا.`,
    };
  }
  hits.push(now);
  return null;
}

/** للاختبارات فقط. */
export function _resetRateLimit() {
  hits.length = 0;
}
