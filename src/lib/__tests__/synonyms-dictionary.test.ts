/**
 * القاموس المركزي للمرادفات — ضمان توحيد ترويسات الأعمدة مهما تقاربت التسميات.
 */
import { describe, it, expect } from "vitest";
import { matchHeader, matchHeaders, normalizeKey, registerSynonyms } from "@/lib/platform/fields";

describe("مرادفات المخزون", () => {
  for (const h of [
    "الرصيد",
    "الكمية المتوفرة",
    "الكميه المتوفره",
    "المتاح",
    "الموجود",
    "رصيد المخزون",
    "المخزون الحالي",
    "Available Qty",
    "On Hand",
    "Current Stock",
    "Balance",
  ]) {
    it(`«${h}» → المخزون`, () => {
      expect(matchHeader(h).field).toBe("stock");
    });
  }
});

describe("مرادفات التكلفة والأسعار والمعرّفات", () => {
  it("التكلفة بمسمياتها المختلفة", () => {
    expect(matchHeader("سعر التكلفة").field).toBe("cost");
    expect(matchHeader("Average Cost").field).toBe("cost");
    expect(matchHeader("متوسط التكلفه").field).toBe("cost");
  });

  it("الأسعار الرسمية", () => {
    expect(matchHeader("السعر الأساسي").field).toBe("price_wholesale_wholesale");
    expect(matchHeader("جمله").field).toBe("price_wholesale");
    expect(matchHeader("تجزئه").field).toBe("price_retail");
  });

  it("المعرّفات والمخزن والعميل والمورد", () => {
    expect(matchHeader("Item Code").field).toBe("sku");
    expect(matchHeader("البيان").field).toBe("name");
    expect(matchHeader("الباركود").field).toBe("barcode");
    expect(matchHeader("المستودع").field).toBe("warehouse");
    expect(matchHeader("كود العميل").field).toBe("customer_code");
    expect(matchHeader("اسم المورد").field).toBe("supplier_name");
  });
});

describe("تطبيع الترويسات", () => {
  it("يتجاهل المسافات الخفية وعلامات الاتجاه والأرقام الفارسية", () => {
    expect(normalizeKey("\u200fالرصيد \u200e")).toBe(normalizeKey("الرصيد"));
    expect(normalizeKey("سعر۱")).toBe(normalizeKey("سعر1"));
  });

  it("لا يفرّق بين وجود أداة التعريف وعدمها", () => {
    expect(normalizeKey("المخزون")).toBe(normalizeKey("مخزون"));
  });
});

describe("توزيع الأعمدة المتقاربة بلا تكرار", () => {
  it("ملف Onyx Pro نموذجي يُوزَّع بدقة", () => {
    const { map } = matchHeaders([
      "رقم الصنف",
      "اسم الصنف",
      "الوحدة",
      "الرصيد",
      "سعر التكلفة",
      "السعر الأساسي",
      "سعر التجزئة",
      "المخزن",
    ]);
    expect(map["رقم الصنف"]).toBe("sku");
    expect(map["اسم الصنف"]).toBe("name");
    expect(map["الرصيد"]).toBe("stock");
    expect(map["سعر التكلفة"]).toBe("cost");
    expect(map["السعر الأساسي"]).toBe("price_wholesale_wholesale");
    expect(map["سعر التجزئة"]).toBe("price_retail");
    expect(map["المخزن"]).toBe("warehouse");
    const fields = Object.values(map);
    expect(new Set(fields).size).toBe(fields.length);
  });
});

describe("توسعة القاموس دون تعديل المحرك", () => {
  it("مرادف مسجَّل وقت التشغيل يُطابق فورًا", () => {
    expect(matchHeader("حصيلة المخزن اليومية").field).not.toBe("stock");
    registerSynonyms({ stock: ["حصيلة المخزن اليومية"] });
    expect(matchHeader("حصيلة المخزن اليومية").field).toBe("stock");
  });
});
