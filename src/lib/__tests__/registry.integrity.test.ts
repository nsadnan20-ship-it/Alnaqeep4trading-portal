import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { PAGES, SIDEBAR_PAGES } from "@/lib/registry/pages";
import { MODULES, MODULE_BY_ID } from "@/lib/registry/modules";
import { PERMISSIONS } from "@/lib/registry/permissions";

const ROUTES_DIR = path.resolve(process.cwd(), "src/routes");

function fileToRoute(file: string) {
  const base = file.replace(/\.tsx$/, "");
  let route = "/" + base.replace(/\./g, "/");
  route = route.replace(/\/index$/, "");
  route = route.replace(/\$(\w+)/g, ":$1");
  return route;
}

describe("Registry integrity (Phase 02 — ERP navigation)", () => {
  it("لا توجد مسارات مكررة في السجل", () => {
    const routes = PAGES.map((p) => p.route);
    expect(new Set(routes).size).toBe(routes.length);
  });

  it("لا توجد معرّفات صفحات مكررة", () => {
    const ids = PAGES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("كل صفحة تنتمي إلى وحدة معرّفة وصلاحية معرّفة", () => {
    for (const p of PAGES) {
      expect(MODULE_BY_ID[p.module], `module ${p.module} for ${p.id}`).toBeTruthy();
      expect(PERMISSIONS[p.permission], `permission ${p.permission} for ${p.id}`).toBeTruthy();
    }
  });

  it("كل صفحات القائمة الجانبية تنتمي لوحدة مفعّلة", () => {
    const enabled = new Set(MODULES.filter((m) => m.enabled).map((m) => m.id));
    for (const p of SIDEBAR_PAGES) expect(enabled.has(p.module)).toBe(true);
  });

  it("لا توجد صفحة إدارية خارج السجل المركزي", () => {
    const files = fs
      .readdirSync(ROUTES_DIR)
      .filter((f) => f.startsWith("admin.") && f.endsWith(".tsx"));
    const registered = new Set(PAGES.map((p) => p.route));
    const missing = files
      .map(fileToRoute)
      .filter((r) => !registered.has(r));
    expect(missing).toEqual([]);
  });
});
