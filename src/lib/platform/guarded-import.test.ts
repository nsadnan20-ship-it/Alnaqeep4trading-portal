import { describe, expect, it } from "vitest";
import { assertReportAdvisorSafe } from "./guarded-import";
import type { ReportAdvisorPreflight } from "./report-advisor-preflight";

function preflight(decision: ReportAdvisorPreflight["decision"]): ReportAdvisorPreflight {
  return {
    mode: "preview_only",
    writesPerformed: false,
    decision,
    quality: {
      score: decision === "quarantine" ? 40 : 96,
      status: decision === "quarantine" ? "blocked" : decision === "review_required" ? "review" : "safe",
      issues: decision === "quarantine"
        ? [{ severity: "critical", code: "NO_DATA_ROWS", count: 1, message: "الملف لا يحتوي سجلات بيانات قابلة للمعاينة" }]
        : [],
    },
    mapping: { mapped: 2, unknown: [], missingRequired: [] },
    source: {
      fileName: "report.xlsx",
      rowCount: decision === "quarantine" ? 0 : 10,
      headerCount: 2,
      kind: "sheet",
      sheet: "Sheet1",
      hash: null,
    },
  };
}

describe("assertReportAdvisorSafe", () => {
  it("يمنع التقرير المعزول قبل الوصول إلى أي مسار كتابة", () => {
    expect(() => assertReportAdvisorSafe(preflight("quarantine"))).toThrow(/تم عزل التقرير تلقائيًا/);
  });

  it("يسمح بحالة المراجعة البشرية دون تنفيذ كتابة", () => {
    const result = preflight("review_required");
    expect(result.writesPerformed).toBe(false);
    expect(() => assertReportAdvisorSafe(result)).not.toThrow();
  });

  it("يسمح بالتقرير الجاهز للاعتماد البشري", () => {
    expect(() => assertReportAdvisorSafe(preflight("ready_for_human_approval"))).not.toThrow();
  });
});
