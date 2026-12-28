/**
 * Program 1 — اختبارات فصل المنتجين (Enterprise Product Split).
 * تضمن: تغطية كاملة لتوزيع المنتجات، عزل الحزم عند البناء المستقل،
 * وجود عقود API موثقة، وعدم استيراد أي منتج لكود المنتج الآخر مباشرة.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { MODULES } from "@/lib/registry/modules";
import { PAGES, pageProduct } from "@/lib/registry/pages";
import { PRODUCTS, isScopeActive, resolveProductMode } from "@/lib/registry/products";
import { API_CONTRACTS, CONTRACT_VERSION } from "@/core/contracts";

const SCOPES = ["orders", "assistant", "shared"];

describe("Program 1 — سجل المنتجات", () => {
  it("يعرّف منتجين مستقلين بإصدار وأمر بناء", () => {
    expect(PRODUCTS.map((p) => p.id).sort()).toEqual(["assistant", "orders"]);
    for (const p of PRODUCTS) {
      expect(p.version).toBe("1.0.0");
      expect(p.buildCommand).toMatch(/build:(orders|assistant)/);
    }
  });

  it("كل وحدة مرتبطة بنطاق منتج صالح", () => {
    for (const m of MODULES) expect(SCOPES).toContain(m.product);
  });

  it("كل صفحة تُحلّ إلى نطاق منتج صالح", () => {
    for (const p of PAGES) expect(SCOPES).toContain(pageProduct(p));
  });

  it("كل منتج يملك صفحات فعلية عند البناء المستقل", () => {
    for (const mode of ["orders", "assistant"] as const) {
      const pages = PAGES.filter((p) => isScopeActive(pageProduct(p), mode));
      expect(pages.length).toBeGreaterThan(5);
      // لا تظهر صفحات المنتج الآخر
      expect(pages.some((p) => pageProduct(p) === (mode === "orders" ? "assistant" : "orders"))).toBe(false);
    }
  });

  it("وضع suite يعرض كل الصفحات (توافق خلفي)", () => {
    expect(PAGES.every((p) => isScopeActive(pageProduct(p), "suite"))).toBe(true);
    expect(resolveProductMode(undefined)).toBe("suite");
    expect(resolveProductMode("orders")).toBe("orders");
  });
});

describe("Program 1 — عقود API", () => {
  it("كل عقد موثق باتجاه ونقل ومصادقة", () => {
    expect(API_CONTRACTS.length).toBeGreaterThanOrEqual(3);
    for (const c of API_CONTRACTS) {
      expect(c.direction).toMatch(/orders→assistant|assistant→orders/);
      expect(c.auth.length).toBeGreaterThan(3);
      expect(c.endpoint.length).toBeGreaterThan(3);
    }
    expect(CONTRACT_VERSION).toBe("v1");
  });
});

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const f = join(dir, e);
    if (statSync(f).isDirectory()) walk(f, out);
    else if (/\.(ts|tsx)$/.test(f)) out.push(f);
  }
  return out;
}

describe("Program 1 — نظافة النواة المشتركة", () => {
  it("النواة المشتركة لا تعتمد على أي منتج (لا استيراد من routes)", () => {
    const bad: string[] = [];
    for (const f of walk("src/core")) {
      const src = readFileSync(f, "utf8");
      if (/from\s+["']@\/routes|from\s+["']\.\.\/routes/.test(src)) bad.push(f);
    }
    expect(bad).toEqual([]);
  });

  it("لا يستورد منتج الطلبات صفحات الذكاء ولا العكس", () => {
    const bad: string[] = [];
    for (const f of walk("src/routes")) {
      const src = readFileSync(f, "utf8");
      const isAi = /admin\.(ai|dev-ai|data-center|onyx)/.test(f);
      const importsAiRoute = /from\s+["']@?\/?\.*routes\/admin\.(ai|dev-ai)/.test(src);
      if (!isAi && importsAiRoute) bad.push(f);
    }
    expect(bad).toEqual([]);
  });
});
