/**
 * حماية الشاشة — اختبارات الإعداد المركزي.
 */
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { isProtectedRoute, SCREEN_PROTECTION_ENABLED } from "../security/screen-protection";

describe("الإعداد المركزي لحماية الشاشة", () => {
  it("الحماية مفعّلة افتراضيًا", () => {
    expect(SCREEN_PROTECTION_ENABLED).toBe(true);
  });

  it("كل الشاشات الحساسة محمية", () => {
    for (const r of [
      "/admin", "/admin/ai", "/admin/pricing", "/admin/catalog", "/admin/orders",
      "/admin/customers", "/admin/reports", "/admin/users", "/admin/audit",
      "/admin/settings", "/shop", "/shop/cart", "/shop/order/12",
    ]) {
      expect(isProtectedRoute(r)).toBe(true);
    }
  });

  it("الشاشات العامة فقط غير محمية", () => {
    for (const r of ["/", "/auth", "/reset-password", "/join/retail", "/demo"]) {
      expect(isProtectedRoute(r)).toBe(false);
    }
  });
});

describe("الطبقة الأصلية Android", () => {
  it("FLAG_SECURE مطبّق مركزيًا ويُعاد عند الاستئناف", () => {
    const base = "android/app/src/main/java/com/alamri/portal";
    expect(existsSync(`${base}/ScreenProtection.java`)).toBe(true);
    const central = readFileSync(`${base}/ScreenProtection.java`, "utf8");
    expect(central).toContain("FLAG_SECURE");
    const main = readFileSync(`${base}/MainActivity.java`, "utf8");
    expect(main).toContain("onResume");
    expect(main).toContain("ScreenProtection.apply");
  });
});

describe("لا تنبيهات مرئية للمستخدم", () => {
  it("لا يوجد حجاب أو رسائل داخل screen-guard", () => {
    const src = readFileSync("src/lib/screen-guard.ts", "utf8");
    expect(src).not.toContain("screen-guard-veil");
    expect(src.includes("toast")).toBe(false);
  });
});
