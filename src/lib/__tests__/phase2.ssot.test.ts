import { describe, expect, it } from "vitest";
import {
  ANALYTICAL_ONLY_SOURCES,
  SSOT_TABLES,
  SsotViolationError,
  assertLane,
  assertWriteAllowed,
  canonicalCode,
  canonicalizeRows,
  effectiveProfile,
  enforceTemporalIntegrity,
  laneOf,
  looseCode,
  matchCode,
  pinProfile,
  resolveConflict,
  shouldDeleteMissing,
} from "@/lib/platform/ssot";
import { matchStock } from "@/lib/platform/stock-reconcile";
import { TARGET_TABLE, onyxTarget } from "@/lib/onyx-import";
import { ONYX_TARGET_TABLE } from "@/lib/integrations/onyx/normalize";
import { IMPORT_KEYS } from "@/lib/import-upsert";

/** المرحلة 2 — SSOT + عزل أونكس + مطابقة المخزون. */

describe("SSOT — سجل الجداول وعزل المسارات", () => {
  it("كل جدول ai_* تحليلي وكل جدول تشغيلي ليس ai_*", () => {
    for (const [t, def] of Object.entries(SSOT_TABLES)) {
      expect(def.lane).toBe(t.startsWith("ai_") ? "analytical" : "operational");
    }
  });

  it("يمنع مصادر أونكس/الذكاء من الكتابة في جداول التشغيل", () => {
    for (const src of ANALYTICAL_ONLY_SOURCES) {
      expect(() => assertWriteAllowed("products", src)).toThrow(SsotViolationError);
      expect(() => assertWriteAllowed("profiles", src)).toThrow(/تحليلي/);
    }
    expect(assertWriteAllowed("ai_stock_snapshot", "onyx_ingest").lane).toBe("analytical");
  });

  it("يسمح للمسار التشغيلي العادي بالكتابة في جداول التشغيل", () => {
    expect(assertWriteAllowed("products", "data_center").lane).toBe("operational");
  });

  it("يرفض أي جدول غير مسجَّل", () => {
    expect(() => assertWriteAllowed("random_table", "ui")).toThrow(/غير مسجَّل/);
  });

  it("كل مخرجات أونكس (الملفات وواجهة الاستقبال) تحليلية", () => {
    for (const k of Object.keys(TARGET_TABLE) as (keyof typeof TARGET_TABLE)[]) {
      expect(laneOf(onyxTarget(k))).toBe("analytical");
    }
    for (const t of Object.values(ONYX_TARGET_TABLE)) expect(laneOf(t)).toBe("analytical");
    expect(() => assertLane("products", "analytical")).toThrow(SsotViolationError);
  });
});

describe("المفاتيح التجارية القياسية", () => {
  it("يحفظ الأصفار البادئة ولا يحوّل النص إلى رقم", () => {
    expect(canonicalCode("007120")).toBe("007120");
    expect(canonicalCode(" 007120 ")).toBe("007120");
    expect(typeof canonicalCode(7120)).toBe("string");
    expect(canonicalCode(7120)).toBe("7120");
  });

  it("يزيل المسافات المتكررة والمحارف الخفية ويوحّد الأرقام العربية", () => {
    expect(canonicalCode("A\u200F ٠٠١٢  B")).toBe("A 0012 B");
  });

  it("المطابقة الدقيقة تميّز الأصفار البادئة والمتساهلة تتجاهلها", () => {
    expect(matchCode("007120")).not.toBe(matchCode("7120"));
    expect(looseCode("007120")).toBe(looseCode("7120"));
  });

  it("يطبّع كل أعمدة المفاتيح داخل الصفوف", () => {
    const [row] = canonicalizeRows([
      { sku: 12, customer_code: " 0045 ", supplier_code: "٠٠٧", name: " اسم  الصنف " },
    ]);
    expect(row).toMatchObject({ sku: "12", customer_code: "0045", supplier_code: "007" });
    expect(row.name).toBe(" اسم  الصنف "); // الأسماء لا تُمس
  });

  it("مفاتيح المطابقة في المحرك تعتمد المفاتيح التجارية لا معرّف قاعدة البيانات", () => {
    expect(IMPORT_KEYS.products.cols).toEqual(["sku"]);
    expect(IMPORT_KEYS.profiles.cols).toEqual(["customer_code"]);
    for (const key of Object.values(IMPORT_KEYS)) expect(key.cols).not.toContain("id");
  });
});

describe("السلامة الزمنية وسياسات الدمج", () => {
  const now = new Date("2026-08-13T00:00:00Z");

  it("يرفض الصفوف ذات التاريخ المستقبلي ويقبل الماضي واليوم", () => {
    const res = enforceTemporalIntegrity(
      [
        { sku: "1", sale_date: "2026-08-12" },
        { sku: "2", sale_date: "2026-08-13" },
        { sku: "3", sale_date: "2026-09-01" },
      ],
      now,
    );
    expect(res.rows.map((r) => r.sku)).toEqual(["1", "2"]);
    expect(res.rejected[0].reason).toBe("future_date:sale_date");
  });

  it("لا يرفض تواريخ الاستحقاق المستقبلية", () => {
    const res = enforceTemporalIntegrity([{ due_date: "2027-01-01" }], now);
    expect(res.rejected).toHaveLength(0);
  });

  it("يحسم تعارض القيم حسب السياسة", () => {
    expect(resolveConflict("existing_wins", 10, 20)).toEqual({ action: "keep", value: 10 });
    expect(resolveConflict("incoming_wins", 10, 20)).toEqual({ action: "write", value: 20 });
    expect(resolveConflict("auto_accept", 10, 20).action).toBe("write");
    expect(resolveConflict("manual_review", 10, 20).action).toBe("review");
    expect(resolveConflict("reject_row", 10, 20).action).toBe("reject");
    expect(resolveConflict("incoming_wins", 10, 10).action).toBe("keep");
  });

  it("غياب السجل لا يحذفه إلا لمجموعة بيانات كاملة صريحة", () => {
    expect(shouldDeleteMissing({ targetTable: "products" }, true)).toBe(false);
    expect(shouldDeleteMissing({ fullDataset: true }, true)).toBe(true);
    expect(shouldDeleteMissing({ fullDataset: true }, false)).toBe(false);
  });
});

describe("ثبات النتائج التاريخية", () => {
  const template = {
    key: "onyx_stock",
    name: "المخزون",
    version: 2,
    erpSource: "generic",
    targetTable: "ai_stock_snapshot",
    duplicatePolicy: "merge",
    columns: [{ field: "sku", required: true }, { field: "quantity" }],
  };

  it("يثبّت لقطة غير قابلة للتغيير من الـ Profile", () => {
    const pinned = pinProfile(template, ["sku", "warehouse"]);
    expect(pinned).toMatchObject({
      profile_id: "onyx_stock",
      version: 2,
      matching_key: ["sku", "warehouse"],
      merge_strategy: "merge",
      required_columns: ["sku"],
    });
    expect(() => {
      (pinned as any).version = 99;
    }).toThrow();
  });

  it("الدفعة التاريخية تُقرأ بإصدارها المثبَّت لا بالإصدار الحالي", () => {
    const pinned = pinProfile(template, ["sku"]);
    expect(effectiveProfile(pinned, { key: "onyx_stock", version: 9 })).toEqual({
      profile_id: "onyx_stock",
      version: 2,
      historical: true,
    });
    expect(effectiveProfile(null, { key: "onyx_stock", version: 9 }).version).toBe(9);
  });
});

describe("وحدة مطابقة المخزون", () => {
  const products = [
    { id: "p1", sku: "007120", name: "سكر", stock: 5 },
    { id: "p2", sku: "8000", name: "أرز", stock: 12 },
    { id: "p3", sku: "DUP-1", name: "زيت أ", stock: 1 },
    { id: "p4", sku: " dup-1 ", name: "زيت ب", stock: 2 },
  ];

  it("يطابق بالمفتاح القياسي ويحسب الفروق فقط", () => {
    const r = matchStock(
      [
        { sku: " 007120 ", quantity: "9" },
        { sku: "8000", quantity: 12 },
      ],
      products,
    );
    expect(r.matched).toBe(2);
    expect(r.willUpdate).toBe(1);
    expect(r.unchanged).toBe(1);
    expect(r.changes[0]).toMatchObject({ productId: "p1", from: 5, to: 9, via: "exact" });
  });

  it("يجمع كميات نفس الصنف عبر المخازن", () => {
    const r = matchStock(
      [
        { sku: "8000", quantity: 4, warehouse: "الرئيسي" },
        { sku: "8000", quantity: 6, warehouse: "فرعي" },
      ],
      products,
    );
    expect(r.analyticalSkus).toBe(1);
    expect(r.changes[0]).toMatchObject({ productId: "p2", from: 12, to: 10 });
  });

  it("يستخدم المطابقة المتساهلة كاحتياطي فقط", () => {
    const r = matchStock([{ sku: "7120", quantity: 3 }], [products[0], products[1]]);
    expect(r.changes[0]).toMatchObject({ productId: "p1", via: "loose", to: 3 });
  });

  it("لا يكتب عند تعدد المطابقات ويعلّم غير المطابق", () => {
    const r = matchStock(
      [
        { sku: "DUP-1", quantity: 7 },
        { sku: "NOPE", quantity: 1 },
      ],
      products,
    );
    expect(r.ambiguous).toEqual([{ sku: "DUP-1", qty: 7, products: 2 }]);
    expect(r.unmatched).toEqual([{ sku: "NOPE", qty: 1 }]);
    expect(r.changes).toHaveLength(0);
  });

  it("الأصناف الغائبة عن اللقطة لا تُصفَّر", () => {
    const r = matchStock([{ sku: "8000", quantity: 12 }], products);
    expect(r.changes).toHaveLength(0);
    expect(r.willUpdate).toBe(0);
  });
});
