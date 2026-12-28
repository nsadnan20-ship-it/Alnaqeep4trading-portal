import { describe, it, expect } from "vitest";
import { normalizeMatchKey, looseMatchKey, cleanKeyValue, compositeKey } from "@/lib/platform/match-key";
import { normalizeRow, dedupeRows } from "@/lib/import-upsert";
import { BUILTIN_TEMPLATES, detectTemplate } from "@/lib/platform/templates";

describe("تطبيع مفاتيح المطابقة", () => {
  it("يوحّد المسافات الخفية والأرقام العربية وحالة الأحرف", () => {
    expect(normalizeMatchKey(" ١٠١٠٣٠٠٣\u200f ")).toBe("10103003");
    expect(normalizeMatchKey("sku-a1")).toBe(normalizeMatchKey("SKU-A1 "));
  });

  it("المطابقة المتساهلة تتجاهل الأصفار البادئة والفواصل", () => {
    expect(looseMatchKey("0010103003")).toBe("10103003");
    expect(looseMatchKey("10-103.003")).toBe("10103003");
  });

  it("cleanKeyValue لا يغيّر حالة الأحرف", () => {
    expect(cleanKeyValue(" sku-A1 ")).toBe("sku-A1");
    expect(cleanKeyValue(10103003)).toBe("10103003");
  });

  it("compositeKey يبني مفتاحًا مركّبًا مطبّعًا", () => {
    expect(compositeKey({ sku: " a1 ", warehouse: "W1" }, ["sku", "warehouse"])).toBe("A1\u0001W1");
  });
});

describe("محرك الاستيراد — المفاتيح نصية دائمًا", () => {
  it("رقم الصنف الرقمي يتحول إلى نص منظّف", () => {
    const r = normalizeRow("products", { sku: 10103003, stock: 5 } as any);
    expect(r.sku).toBe("10103003");
  });

  it("الاختلاف بحالة الأحرف/المسافات يُعد صفًا واحدًا", () => {
    const rows = [{ sku: "A-1", stock: 1 }, { sku: " a-1 ", stock: 7 }].map((r) =>
      normalizeRow("products", r as any),
    );
    const { unique, duplicated } = dedupeRows("products", rows);
    expect(duplicated).toBe(1);
    expect(unique).toHaveLength(1);
  });
});

describe("قالب أرصدة المخزون", () => {
  it("ملف (رقم الصنف + الرصيد) يُوجَّه إلى جدول الأصناف لا إلى لقطة الذكاء", () => {
    const hit = detectTemplate(BUILTIN_TEMPLATES, ["رقم الصنف", "الرصيد"]);
    expect(hit?.template.targetTable).toBe("products");
  });

  it("وجود عمود المخزن يوجّه الملف إلى اللقطة التحليلية", () => {
    const hit = detectTemplate(BUILTIN_TEMPLATES, ["رقم الصنف", "المخزن", "الكمية"]);
    expect(hit?.template.targetTable).toBe("ai_stock_snapshot");
  });
});
