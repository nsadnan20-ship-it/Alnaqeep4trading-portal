import { describe, it, expect } from "vitest";
import { normalizeRow } from "../import-upsert";

describe("تقريب الأعمدة الصحيحة قبل الكتابة", () => {
  it("الكميات العشرية تُقرَّب بدل إسقاط الدفعة", () => {
    const r = normalizeRow("products", { sku: " 10101010 ", stock: "34.25" } as any) as any;
    expect(r.stock).toBe(34);
    expect(r.sku).toBe("10101010");
  });

  it("القيم غير الرقمية تصبح NULL فتُحفظ القيمة السابقة", () => {
    expect((normalizeRow("products", { sku: "1", stock: "غير محدد" } as any) as any).stock).toBeNull();
  });

  it("الخلية الفارغة لا تصفّر المخزون", () => {
    expect((normalizeRow("products", { sku: "1", stock: "" } as any) as any).stock).toBeNull();
  });
});
