import {
  ImportPlatformError,
  buildMappingPlan,
  validateImport as validateImportBase,
  type MappingPlan,
  type ValidateOptions,
} from "./import.service";
import { buildAutoTemplate, detectTemplate, type TemplateDef } from "./templates";
import {
  buildReportAdvisorPreflight,
  type ReportAdvisorPreflight,
} from "./report-advisor-preflight";

function planWithApprovedMapping(
  template: TemplateDef,
  opts: ValidateOptions,
): MappingPlan {
  const plan = buildMappingPlan(template, opts.parsed.headers, opts.learned);
  if (!opts.mapping) return plan;

  const map = { ...opts.mapping };
  const mappedHeaders = new Set(Object.keys(map));
  const usedFields = new Set(Object.values(map));

  return {
    ...plan,
    map,
    unmatched: opts.parsed.headers.filter((header) => !mappedHeaders.has(header)),
    missingRequired: template.columns
      .filter((column) => column.required && !usedFields.has(column.field))
      .map((column) => column.field),
  };
}

/**
 * يحسب فحص Report-Advisor بنفس القالب والربط اللذين سيستخدمهما محرك الاستيراد.
 * هذه الدالة قراءة فقط ولا تستدعي Supabase ولا تنفذ أي كتابة.
 */
export function reportAdvisorForImport(opts: ValidateOptions): ReportAdvisorPreflight {
  const chosen = opts.templateKey
    ? opts.templates.find((template) => template.key === opts.templateKey)
    : detectTemplate(opts.templates, opts.parsed.headers, opts.learned)?.template
      ?? buildAutoTemplate(opts.templates, opts.parsed.headers, opts.learned)
      ?? undefined;

  const plan = chosen ? planWithApprovedMapping(chosen, opts) : null;
  return buildReportAdvisorPreflight(opts.parsed, plan);
}

/**
 * بوابة مركزية إلزامية قبل Sandbox.
 * quarantine يوقف المسار قبل التحقق التطبيقي، وبالتالي قبل أي إمكانية كتابة.
 */
export function assertReportAdvisorSafe(preflight: ReportAdvisorPreflight): void {
  if (preflight.decision !== "quarantine") return;

  const reasons = preflight.quality.issues
    .filter((issue) => issue.severity === "critical")
    .map((issue) => issue.message);

  throw new ImportPlatformError(
    "report_advisor_quarantine",
    reasons.length
      ? `تم عزل التقرير تلقائيًا: ${reasons.join("، ")}`
      : "تم عزل التقرير تلقائيًا بواسطة مستشار التقارير قبل أي كتابة.",
  );
}

/**
 * البديل الرسمي لـ validateImport عند الاستيراد من نقطة الدخول المركزية
 * @/lib/platform. يبقي validateImport الأصلي دون تغيير ويضيف قبله حارسًا آمنًا.
 */
export function validateImport(opts: ValidateOptions) {
  const preflight = reportAdvisorForImport(opts);
  assertReportAdvisorSafe(preflight);
  return validateImportBase(opts);
}
