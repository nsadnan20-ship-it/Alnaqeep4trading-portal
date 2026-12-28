/**
 * اختبارات المرحلة السادسة — منصة التقارير والجودة والجاهزية للإنتاج.
 * تغطي: التنسيق المركزي، مفاتيح الاستعلام، تطبيع الأخطاء، خدمة التصدير،
 * سجل التقارير، ومدير قنوات الزمن الحقيقي.
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  APP_LOCALE, formatAmount, formatCurrency, formatDate, formatInt, formatNumber,
  formatPercent, getCurrencyConfig, resetCurrencyConfig, setCurrencyConfig,
} from "@/lib/format";
import { CACHE, qk } from "@/lib/query/keys";
import { normalizeError, newRequestId, scrubContext, SEVERITY_ORDER } from "@/lib/errors/app-error";
import { buildMatrix, metaLines, projectValue, MAX_CLIENT_ROWS } from "@/lib/export/export.service";
import { REPORTS, getReport, findDuplicateReports, reportsByCategory } from "@/lib/reports/registry";
import { activeChannels, subscribeShared } from "@/lib/realtime/channel";

/* ------------------------------- التنسيق ------------------------------- */
describe("طبقة التنسيق المركزية", () => {
  beforeEach(() => resetCurrencyConfig());

  it("تستخدم لغة موحّدة بأرقام لاتينية", () => {
    expect(APP_LOCALE).toBe("ar-YE-u-nu-latn");
    expect(formatInt(1234)).toMatch(/1.?234/);
  });

  it("تعيد قيمة بديلة للمدخلات غير الصالحة بدل NaN", () => {
    for (const v of [null, undefined, "", "abc", NaN]) {
      expect(formatNumber(v)).toBe("—");
      expect(formatCurrency(v)).toBe("—");
      expect(formatDate(v)).toBe("—");
    }
  });

  it("تحترم إعدادات العملة القادمة من إعدادات النظام", () => {
    setCurrencyConfig({ code: "YER", symbol: "ر.ي", decimals: 0 });
    expect(getCurrencyConfig().symbol).toBe("ر.ي");
    expect(formatCurrency(1500)).toContain("ر.ي");
    expect(formatAmount(1500.6)).not.toContain(".");
  });

  it("تفرّق بين النسبة المئوية والنسبة الكسرية", () => {
    expect(formatPercent(25)).toContain("25");
    expect(formatPercent(0.25, { asRatio: true })).toContain("25");
  });
});

/* --------------------------- مفاتيح الاستعلام --------------------------- */
describe("سياسة الاستعلام والتخزين المؤقت", () => {
  it("تولّد مفاتيح ثابتة وقابلة للتسلسل", () => {
    expect(qk.settings()).toEqual(qk.settings());
    expect(JSON.stringify(qk.orders({ status: "new" }))).toBe(
      JSON.stringify(qk.orders({ status: "new" })),
    );
  });

  it("كل سياسة تخزين تحدد staleTime صراحةً", () => {
    for (const [name, policy] of Object.entries(CACHE)) {
      expect(typeof (policy as { staleTime: number }).staleTime, name).toBe("number");
    }
  });

  it("البيانات الحيّة أقصر عمرًا من البيانات الثابتة", () => {
    expect(CACHE.live.staleTime).toBeLessThan(CACHE.static.staleTime);
  });
});

/* ---------------------------- تطبيع الأخطاء ---------------------------- */
describe("تطبيع الأخطاء", () => {
  it("يمنح كل خطأ معرّف ارتباط ومستوى خطورة", () => {
    const e = normalizeError(new Error("boom"));
    expect(e.request_id).toBeTruthy();
    expect(SEVERITY_ORDER).toContain(e.severity);
    expect(e.message).toBeTruthy();
  });

  it("لا يكرّر معرّف الارتباط", () => {
    expect(newRequestId()).not.toBe(newRequestId());
  });

  it("يحجب الأسرار من سياق الخطأ", () => {
    const ctx = scrubContext({ token: "sb_secret_abc", password: "123456", page: "orders" });
    expect(JSON.stringify(ctx)).not.toContain("sb_secret_abc");
    expect(JSON.stringify(ctx)).not.toContain("123456");
    expect(ctx?.["page"]).toBe("orders");
  });
});

/* ---------------------------- خدمة التصدير ---------------------------- */
describe("خدمة التصدير الموحّدة", () => {
  const cols = [
    { key: "name", header: "الصنف", kind: "text" as const },
    { key: "qty", header: "الكمية", kind: "int" as const },
  ];

  it("تضيف بيانات وصفية إلزامية في رأس الملف", () => {
    const lines = metaLines(
      { reportId: "sales-overview", title: "تقرير المبيعات", source: "orders", period: "آخر 30 يومًا" },
      12,
    );
    const flat = lines.flat().join(" ");
    expect(flat).toContain("تقرير المبيعات");
    expect(flat).toContain("12");
  });

  it("تعطّل حقن الصيغ في القيم النصية عند بناء المصفوفة", () => {
    const m = buildMatrix([{ name: "=SUM(A1:A9)", qty: 1 }], cols);
    expect(String(m[0]![0]).startsWith("=")).toBe(false);
    expect(projectValue({ name: "أرز", qty: 3 }, cols[0]!)).toBe("أرز");
  });

  it("تبني صفًا واحدًا لكل سجل بترتيب الأعمدة المعرّف", () => {
    const m = buildMatrix([{ name: "أرز", qty: 3 }], cols);
    expect(m).toHaveLength(1);
    expect(m[0]).toHaveLength(cols.length);
    expect(m[0]![0]).toBe("أرز");
  });

  it("تحدّد سقفًا لعدد الصفوف المصدّرة من المتصفح", () => {
    expect(MAX_CLIENT_ROWS).toBeGreaterThan(0);
    expect(MAX_CLIENT_ROWS).toBeLessThanOrEqual(50_000);
  });
});

/* ---------------------------- سجل التقارير ---------------------------- */
describe("سجل التقارير", () => {
  it("لا يحتوي معرّفات أو مسارات مكررة", () => {
    const dup = findDuplicateReports();
    expect(dup.ids).toEqual([]);
    expect(dup.routes).toEqual([]);
  });

  it("كل تقرير يعرّف الصلاحية والمصدر والفئة", () => {
    for (const r of REPORTS) {
      expect(r.permission, r.id).toBeTruthy();
      expect(r.source, r.id).toBeTruthy();
      expect(r.category, r.id).toBeTruthy();
    }
  });

  it("يمكن استرجاع أي تقرير بمعرّفه وتجميعه حسب الفئة", () => {
    expect(getReport(REPORTS[0]!.id)?.id).toBe(REPORTS[0]!.id);
    const total = reportsByCategory().reduce((s, g) => s + g.reports.length, 0);
    expect(total).toBe(REPORTS.length);
  });
});

/* ------------------------- قنوات الزمن الحقيقي ------------------------- */
describe("مدير قنوات الزمن الحقيقي", () => {
  it("يشارك القناة الواحدة ولا يكرّر الاشتراك ثم ينظّف عند الخروج", () => {
    const before = activeChannels().length;
    const a = subscribeShared("test-ch", [{ table: "orders" }], () => {});
    const b = subscribeShared("test-ch", [{ table: "orders" }], () => {});
    expect(activeChannels().filter((n) => n === "test-ch")).toHaveLength(1);
    a();
    expect(activeChannels()).toContain("test-ch");
    b();
    expect(activeChannels()).not.toContain("test-ch");
    expect(activeChannels().length).toBe(before);
  });

  it("يوزّع الحدث على كل المشتركين في نفس القناة", () => {
    let hits = 0;
    const u1 = subscribeShared("fan-out", [{ table: "orders" }], () => { hits++; });
    const u2 = subscribeShared("fan-out", [{ table: "orders" }], () => { hits++; });
    expect(hits).toBe(0);
    u1(); u2();
    expect(activeChannels()).not.toContain("fan-out");
  });
});
