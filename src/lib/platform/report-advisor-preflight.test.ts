import { describe, expect, it } from "vitest";
import { buildReportAdvisorPreflight } from "./report-advisor-preflight";
import type { MappingPlan, ParsedFile } from "./import.service";

function parsed(overrides: Partial<ParsedFile> = {}): ParsedFile {
  return {
    fileName: "inventory.csv",
    size: 100,
    sheet: "Sheet1",
    sheets: ["Sheet1"],
    headers: ["رقم الصنف", "الرصيد الحالي"],
    rows: [{ "رقم الصنف": "1001", "الرصيد الحالي": 12 }],
    kind: "csv",
    notes: [],
    hash: "abc",
    ...overrides,
  };
}

function plan(overrides: Partial<MappingPlan> = {}): MappingPlan {
  return {
    template: {} as MappingPlan["template"],
    matches: [],
    map: { "رقم الصنف": "sku", "الرصيد الحالي": "current_stock" },
    unmatched: [],
    missingRequired: [],
    fields: [],
    ...overrides,
  };
}

describe("buildReportAdvisorPreflight", () => {
  it("يبقى معاينة فقط ولا ينفذ كتابة عندما تكون البيانات سليمة", () => {
    const result = buildReportAdvisorPreflight(parsed(), plan());
    expect(result.mode).toBe("preview_only");
    expect(result.writesPerformed).toBe(false);
    expect(result.decision).toBe("ready_for_human_approval");
    expect(result.quality.status).toBe("safe");
  });

  it("يعزل التقرير إذا فقد حقلًا مطلوبًا", () => {
    const result = buildReportAdvisorPreflight(
      parsed(),
      plan({ missingRequired: ["current_stock"] }),
    );
    expect(result.decision).toBe("quarantine");
    expect(result.quality.status).toBe("blocked");
    expect(result.quality.issues.some((issue) => issue.code === "MISSING_REQUIRED_FIELDS")).toBe(true);
  });

  it("يطلب مراجعة عند وجود أعمدة غير مربوطة دون السماح بالكتابة", () => {
    const result = buildReportAdvisorPreflight(
      parsed({ headers: ["رقم الصنف", "الرصيد الحالي", "حقل خاص"] }),
      plan({ unmatched: ["حقل خاص"] }),
    );
    expect(result.decision).toBe("review_required");
    expect(result.writesPerformed).toBe(false);
  });
});
