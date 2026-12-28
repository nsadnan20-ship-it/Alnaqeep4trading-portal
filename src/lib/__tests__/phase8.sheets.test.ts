/**
 * المرحلة الثامنة — اختبارات بوابة أوراق العمل الموحّدة.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { assertFileAllowed, SheetSecurityError } from "@/lib/platform/sheets";

const SRC = join(process.cwd(), "src");

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

describe("بوابة أوراق العمل (Phase 8)", () => {
  const files = walk(SRC);

  it("لا يوجد أي استيراد ساكن لمكتبات التصدير الثقيلة خارج البوابة", () => {
    const offenders = files.filter((f) => {
      const s = readFileSync(f, "utf8");
      return /^\s*import[^\n]*from\s+"(xlsx|exceljs|jspdf|jspdf-autotable)"/m.test(s);
    });
    expect(offenders).toEqual([]);
  });

  it("ملف xlsx-safe القديم تمت إزالته لصالح البوابة", () => {
    expect(files.some((f) => f.endsWith("xlsx-safe.ts"))).toBe(false);
  });

  it("يرفض الملفات ذات الامتداد غير المسموح", () => {
    const bad = new File(["x"], "malware.exe", { type: "application/octet-stream" });
    expect(() => assertFileAllowed(bad)).toThrow(SheetSecurityError);
  });

  it("يقبل ملف Excel صالح الحجم", () => {
    const ok = new File(["x"], "products.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    expect(assertFileAllowed(ok).ok).toBe(true);
  });
});
