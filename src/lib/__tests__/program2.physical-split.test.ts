/**
 * Program 2 — اختبارات الفصل الفيزيائي.
 * تضمن أن كل منتج يبني مسارات نطاقه فقط، وأن ملفات الإعداد المستقلة موجودة.
 */
import { describe, it, expect } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { productRouteIgnorePattern } from "../../build-config/product-routes";

const ROUTES = readdirSync("src/routes").filter((f) => /\.tsx?$/.test(f));

function included(mode: "orders" | "assistant") {
  const re = new RegExp(productRouteIgnorePattern(mode)!);
  return ROUTES.filter((f) => !re.test(f));
}

describe("Program 2 — عزل المسارات وقت البناء", () => {
  it("بناء Orders يستبعد كل مسارات المساعد", () => {
    const files = included("orders");
    expect(files.some((f) => /^admin\.(ai|dev-ai|data-center|onyx)/.test(f))).toBe(false);
    expect(files.some((f) => f.startsWith("_shop."))).toBe(true);
  });

  it("بناء Assistant يستبعد كل مسارات الطلبات", () => {
    const files = included("assistant");
    expect(files.some((f) => f.startsWith("_shop."))).toBe(false);
    expect(files.some((f) => /^admin\.ai\./.test(f))).toBe(true);
  });

  it("وضع suite لا يستبعد شيئًا (توافق خلفي)", () => {
    expect(productRouteIgnorePattern(undefined)).toBeUndefined();
  });
});

describe("Program 2 — تطابق أنماط العزل المضمّنة في vite.config.ts", () => {
  it("vite.config.ts يحتوي نفس أنماط ASSISTANT_ONLY و ORDERS_ONLY", () => {
    const cfg = readFileSync("vite.config.ts", "utf8");
    for (const mode of ["orders", "assistant"] as const) {
      const pattern = productRouteIgnorePattern(mode)!;
      expect(cfg.includes(pattern)).toBe(true);
    }
  });
});

describe("Program 2 — ملفات إعداد مستقلة لكل منتج", () => {
  for (const app of ["orders", "assistant"]) {
    it(`apps/${app} يملك package.json و vite.config.ts و tsconfig.json و .env.example`, () => {
      for (const f of ["package.json", "vite.config.ts", "tsconfig.json", ".env.example"]) {
        expect(existsSync(`apps/${app}/${f}`)).toBe(true);
      }
    });
  }
});
