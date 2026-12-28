import { describe, it, expect, beforeEach } from "vitest";
import {
  PERF_TARGETS, JOB_TIMEOUT_BUDGETS, withJobBudget, JobTimeoutError,
  measure, perfSnapshot, resetPerf, percentile, recordLatency,
  assertStreamable, DatasetTooLargeError, processInBatches, MAX_ROWS_IN_MEMORY,
} from "@/lib/perf/budgets";
import { fingerprintRows, verifyRestore } from "@/lib/perf/restore-verify";

beforeEach(() => resetPerf());

describe("Phase 7 — أهداف الأداء وقياس P95", () => {
  it("يحدد أهدافاً صريحة للقراءة والكتابة والمعاينة", () => {
    expect(PERF_TARGETS.api_read_p95).toBe(300);
    expect(PERF_TARGETS.api_write_p95).toBeGreaterThan(PERF_TARGETS.api_read_p95);
    expect(PERF_TARGETS.preview_render_p95).toBe(1500);
  });

  it("يحسب P95 بدقة", () => {
    const vals = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(vals, 95)).toBe(95);
    expect(percentile(vals, 50)).toBe(50);
  });

  it("يقارن القياس الفعلي بالهدف ويكشف التجاوز", async () => {
    for (let i = 0; i < 40; i += 1) await measure("api_read_p95", async () => undefined);
    let snap = perfSnapshot().find((s) => s.metric === "api_read_p95")!;
    expect(snap.count).toBe(40);
    expect(snap.withinTarget).toBe(true);
    recordLatency("api_read_p95", 5000);
    for (let i = 0; i < 5; i += 1) recordLatency("api_read_p95", 5000);
    snap = perfSnapshot().find((s) => s.metric === "api_read_p95")!;
    expect(snap.withinTarget).toBe(false);
  });

  it("اختبار حِمل: 2000 عملية متزامنة تبقى ضمن هدف القراءة", async () => {
    await Promise.all(
      Array.from({ length: 2000 }, () => measure("api_read_p95", async () => Math.random())),
    );
    const snap = perfSnapshot().find((s) => s.metric === "api_read_p95")!;
    expect(snap.p95).toBeLessThanOrEqual(PERF_TARGETS.api_read_p95);
  });
});

describe("Phase 7 — ميزانيات المهل للمهام الخلفية", () => {
  it("لكل نوع مهمة ميزانية زمنية محددة", () => {
    expect(Object.keys(JOB_TIMEOUT_BUDGETS)).toContain("import_chunk");
    expect(JOB_TIMEOUT_BUDGETS.import_chunk).toBeLessThan(JOB_TIMEOUT_BUDGETS.import_job);
  });

  it("ينهي المهمة المتجاوزة بأمان مع إشارة إلغاء", async () => {
    let aborted = false;
    await expect(
      withJobBudget("import_chunk", (signal) => new Promise((resolve) => {
        signal.addEventListener("abort", () => { aborted = true; });
        setTimeout(resolve, 200);
      }), 30),
    ).rejects.toBeInstanceOf(JobTimeoutError);
    expect(aborted).toBe(true);
  });

  it("يمرر النتيجة عند الالتزام بالميزانية", async () => {
    await expect(withJobBudget("import_chunk", async () => "ok", 500)).resolves.toBe("ok");
  });
});

describe("Phase 7 — منع تحميل مجموعة البيانات كاملة في الذاكرة", () => {
  it("يرفض دفعة أكبر من السقف", () => {
    expect(() => assertStreamable(MAX_ROWS_IN_MEMORY + 1)).toThrow(DatasetTooLargeError);
    expect(() => assertStreamable(MAX_ROWS_IN_MEMORY)).not.toThrow();
  });

  it("يعالج 50 ألف صف على دفعات دون تجميعها", async () => {
    const rows = Array.from({ length: 50_000 }, (_, i) => i);
    let maxBatch = 0; let seen = 0;
    await processInBatches(rows, 1000, async (batch) => {
      maxBatch = Math.max(maxBatch, batch.length);
      seen += batch.length;
      assertStreamable(batch.length);
    });
    expect(seen).toBe(50_000);
    expect(maxBatch).toBe(1000);
  });
});

describe("Phase 7 — التحقق من سلامة البيانات بعد الاستعادة", () => {
  const before = [
    { id: "1", name: "سكر", stock: 10 },
    { id: "2", name: "أرز", stock: 4 },
  ];

  it("بصمة مستقلة عن ترتيب السجلات", () => {
    const a = fingerprintRows("products", before);
    const b = fingerprintRows("products", [...before].reverse());
    expect(a.checksum).toBe(b.checksum);
    expect(a.rows).toBe(2);
  });

  it("استعادة مطابقة تُعتبر سليمة", () => {
    const res = verifyRestore([fingerprintRows("products", before)], [fingerprintRows("products", before)]);
    expect(res.ok).toBe(true);
    expect(res.tables[0].match).toBe(true);
  });

  it("يكشف فقدان صف أو تغيّر قيمة بعد الاستعادة", () => {
    const missing = verifyRestore(
      [fingerprintRows("products", before)],
      [fingerprintRows("products", before.slice(0, 1))],
    );
    expect(missing.ok).toBe(false);
    expect(missing.problems[0]).toContain("عدم تطابق");

    const mutated = verifyRestore(
      [fingerprintRows("products", before)],
      [fingerprintRows("products", [{ id: "1", name: "سكر", stock: 99 }, before[1]])],
    );
    expect(mutated.ok).toBe(false);
  });

  it("يكشف غياب الجدول كلياً بعد الاستعادة", () => {
    const res = verifyRestore([fingerprintRows("orders", before)], []);
    expect(res.ok).toBe(false);
    expect(res.problems[0]).toContain("غير موجود");
  });
});
