import type { MappingPlan, ParsedFile } from "./import.service";

export type ReportAdvisorDecision =
  | "ready_for_human_approval"
  | "review_required"
  | "quarantine";

export type ReportAdvisorIssue = {
  severity: "critical" | "warning";
  code: string;
  count: number;
  message: string;
};

export type ReportAdvisorPreflight = {
  mode: "preview_only";
  writesPerformed: false;
  decision: ReportAdvisorDecision;
  quality: {
    score: number;
    status: "safe" | "review" | "blocked";
    issues: ReportAdvisorIssue[];
  };
  mapping: {
    mapped: number;
    unknown: string[];
    missingRequired: string[];
  };
  source: {
    fileName: string;
    rowCount: number;
    headerCount: number;
    kind: ParsedFile["kind"];
    sheet: string;
    hash: string | null;
  };
};

function duplicateHeaders(headers: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const raw of headers) {
    const header = String(raw ?? "").trim();
    if (seen.has(header)) duplicates.add(header);
    else seen.add(header);
  }
  return [...duplicates];
}

/**
 * طبقة فحص استشارية آمنة فوق محرك الاستيراد الحالي.
 * لا تحفظ ولا تعدّل أي سجل، ولا تستدعي Supabase أو runImportJob.
 * هدفها إعطاء قرار مبكر قبل sandbox/apply مع الحفاظ على المحرك الحالي
 * كمصدر الحقيقة الوحيد للكتابة.
 */
export function buildReportAdvisorPreflight(
  parsed: ParsedFile,
  plan?: MappingPlan | null,
): ReportAdvisorPreflight {
  const issues: ReportAdvisorIssue[] = [];
  const duplicates = duplicateHeaders(parsed.headers);
  const blankHeaders = parsed.headers.filter((h) => !String(h ?? "").trim());
  const unknown = plan?.unmatched ?? [];
  const missingRequired = plan?.missingRequired ?? [];

  if (!parsed.rows.length) {
    issues.push({
      severity: "critical",
      code: "NO_DATA_ROWS",
      count: 1,
      message: "الملف لا يحتوي سجلات بيانات قابلة للمعاينة",
    });
  }
  if (duplicates.length) {
    issues.push({
      severity: "critical",
      code: "DUPLICATE_HEADERS",
      count: duplicates.length,
      message: "توجد أسماء أعمدة مكررة داخل التقرير",
    });
  }
  if (blankHeaders.length) {
    issues.push({
      severity: "critical",
      code: "MISSING_HEADERS",
      count: blankHeaders.length,
      message: "توجد أعمدة بلا أسماء ويجب مراجعتها قبل الاعتماد",
    });
  }
  if (missingRequired.length) {
    issues.push({
      severity: "critical",
      code: "MISSING_REQUIRED_FIELDS",
      count: missingRequired.length,
      message: "التقرير يفتقد حقولًا إلزامية في القالب المحدد",
    });
  }
  if (unknown.length) {
    issues.push({
      severity: "warning",
      code: "UNKNOWN_HEADERS",
      count: unknown.length,
      message: "توجد أعمدة لم تُربط بعد بحقول النظام الرسمية",
    });
  }

  const critical = issues
    .filter((issue) => issue.severity === "critical")
    .reduce((sum, issue) => sum + issue.count, 0);
  const warnings = issues
    .filter((issue) => issue.severity === "warning")
    .reduce((sum, issue) => sum + issue.count, 0);
  const score = Math.max(0, 100 - critical * 12 - warnings * 2);
  const status = critical ? "blocked" : score >= 90 ? "safe" : "review";
  const decision: ReportAdvisorDecision = critical
    ? "quarantine"
    : warnings
      ? "review_required"
      : "ready_for_human_approval";

  return {
    mode: "preview_only",
    writesPerformed: false,
    decision,
    quality: { score, status, issues },
    mapping: {
      mapped: plan ? Object.keys(plan.map).length : 0,
      unknown,
      missingRequired,
    },
    source: {
      fileName: parsed.fileName,
      rowCount: parsed.rows.length,
      headerCount: parsed.headers.length,
      kind: parsed.kind,
      sheet: parsed.sheet,
      hash: parsed.hash,
    },
  };
}
