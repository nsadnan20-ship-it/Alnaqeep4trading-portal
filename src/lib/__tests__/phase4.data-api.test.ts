/**
 * اختبارات المرحلة الرابعة: طبقة البيانات والـ API الموحّدة وتكامل Onyx.
 * الهدف: إثبات التوافق الخلفي (Backward Compatibility) وعدم تغيّر السلوك.
 */
import { describe, it, expect } from "vitest";
import { apiError, apiOk, apiPreflight, apiMethodNotAllowed, bearerToken, validate, CORS_HEADERS } from "@/lib/api/http";
import {
  ONYX_DATASETS,
  ONYX_LIMITS,
  ONYX_TARGET_TABLE,
  isOnyxDataset,
  normalizeOnyxRows,
} from "@/lib/integrations/onyx/normalize";

describe("طبقة API الموحّدة", () => {
  it("تحافظ على شكل جسم الخطأ القديم { error }", async () => {
    const res = apiError(401, "invalid_api_key");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "invalid_api_key" });
  });

  it("تحافظ على شكل جسم النجاح القديم { ok: true, ... }", async () => {
    const res = apiOk({ batch_id: "b1", written: 3, deduped: 0 });
    expect(await res.json()).toEqual({ ok: true, batch_id: "b1", written: 3, deduped: 0 });
  });

  it("تضيف حقولًا تفصيلية دون كسر رمز الخطأ", async () => {
    expect(await apiError(413, "too_many_rows", { max: 100 }).json()).toEqual({ error: "too_many_rows", max: 100 });
  });

  it("تُرجع ترويسات CORS على كل الاستجابات", () => {
    for (const res of [apiOk(), apiError(500, "internal_error"), apiPreflight(), apiMethodNotAllowed()]) {
      expect(res.headers.get("access-control-allow-origin")).toBe(CORS_HEADERS["access-control-allow-origin"]);
    }
  });

  it("preflight = 204 و GET غير مدعوم = 405", () => {
    expect(apiPreflight().status).toBe(204);
    expect(apiMethodNotAllowed().status).toBe(405);
  });

  it("تستخرج توكن Bearer بغض النظر عن حالة الأحرف", () => {
    expect(bearerToken(new Request("http://x", { headers: { authorization: "Bearer abc" } }))).toBe("abc");
    expect(bearerToken(new Request("http://x", { headers: { authorization: "bearer  abc " } }))).toBe("abc");
    expect(bearerToken(new Request("http://x"))).toBe("");
  });

  it("التحقق الموحّد يعيد نفس الشكل عند النجاح والفشل", () => {
    expect(validate(() => 5)).toEqual({ ok: true, value: 5 });
    const bad = validate(() => {
      throw new Error("boom");
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.issues[0]?.message).toBe("boom");
  });
});

describe("تكامل Onyx — تطبيع البيانات", () => {
  it("يحافظ على مجموعات البيانات وجداولها الهدف", () => {
    expect([...ONYX_DATASETS]).toEqual(["products", "stock", "sales", "customers"]);
    expect(ONYX_TARGET_TABLE.stock).toBe("ai_stock_snapshot");
    expect(isOnyxDataset("sales")).toBe(true);
    expect(isOnyxDataset("orders")).toBe(false);
  });

  it("يحافظ على الحدود التشغيلية السابقة", () => {
    expect(ONYX_LIMITS.MAX_ROWS).toBe(20000);
    expect(ONYX_LIMITS.MAX_PAYLOAD_BYTES).toBe(5 * 1024 * 1024);
    expect(ONYX_LIMITS.RATE_LIMIT_PER_MIN).toBe(10);
  });

  it("products: يستبعد الصفوف بدون SKU ويحوّل الأرقام", () => {
    const out = normalizeOnyxRows("products", [{ sku: " A1 ", name: "زيت", price: "10" }, { name: "بدون" }], "b1");
    expect(out).toEqual([
      { batch_id: "b1", sku: "A1", name: "زيت", unit: null, category: null, price: 10, cost: null },
    ]);
  });

  it("stock: كمية افتراضية صفر ومخزن نصي فارغ", () => {
    expect(normalizeOnyxRows("stock", [{ sku: "A1" }], "b1")[0]).toEqual({
      batch_id: "b1",
      sku: "A1",
      warehouse: "",
      quantity: 0,
      snapshot_date: null,
    });
  });

  it("sales: يشترط SKU وتاريخ البيع معًا", () => {
    const out = normalizeOnyxRows("sales", [{ sku: "A1", sale_date: "2026-01-01", quantity: 2, revenue: 20 }, { sku: "A2" }], "b1");
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ sku: "A1", quantity: 2, revenue: 20, customer_code: "" });
  });

  it("customers: يستبعد الصفوف بدون كود", () => {
    const out = normalizeOnyxRows("customers", [{ code: "C1", name: "أحمد" }, { name: "بلا كود" }], "b1");
    expect(out).toEqual([{ batch_id: "b1", code: "C1", name: "أحمد", phone: null, city: null, tier: null }]);
  });
});
