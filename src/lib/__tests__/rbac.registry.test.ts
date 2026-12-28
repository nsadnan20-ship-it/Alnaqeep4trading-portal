/**
 * اختبارات RBAC — المرحلة الثالثة
 * تتحقق من أن السجل المركزي متسق ذاتيًا وأن كل صفحة/عملية مرتبطة بصلاحية.
 * (تطابق السجل مع قاعدة البيانات يُفحص بمقارنة role_permissions مع نفس الخريطة.)
 */
import { describe, it, expect } from "vitest";
import {
  PERMISSIONS, ALL_PERMISSIONS, ROLES, ROLE_PERMISSIONS,
  PERMISSION_ENFORCEMENT, permissionsForRoles, type PermissionKey,
} from "@/lib/registry/permissions";
import { PAGES } from "@/lib/registry/pages";

describe("سجل الصلاحيات المركزي", () => {
  it("لا توجد صفحة إدارية بدون صلاحية معرفة", () => {
    for (const page of PAGES) {
      expect(page.permission, `page ${page.id}`).toBeTruthy();
      expect(ALL_PERMISSIONS, `page ${page.id} → ${page.permission}`).toContain(page.permission);
    }
  });

  it("كل صلاحية مسندة لدور واحد على الأقل", () => {
    const assigned = new Set<string>();
    for (const perms of Object.values(ROLE_PERMISSIONS)) perms.forEach((p) => assigned.add(p));
    for (const p of ALL_PERMISSIONS) expect(assigned.has(p), `orphan permission ${p}`).toBe(true);
  });

  it("كل صلاحية تتبع نمط resource.action ولها وصف", () => {
    for (const p of ALL_PERMISSIONS) {
      expect(p).toMatch(/^[a-z]+(\.[a-z]+)+$/);
      expect(PERMISSIONS[p].length).toBeGreaterThan(2);
    }
  });

  it("admin و system_admin يملكان كل الصلاحيات، والعميل لا يملك أيًا منها", () => {
    expect(ROLE_PERMISSIONS.admin.length).toBe(ALL_PERMISSIONS.length);
    expect(ROLE_PERMISSIONS.system_admin.length).toBe(ALL_PERMISSIONS.length);
    expect(ROLE_PERMISSIONS.customer.length).toBe(0);
    expect(permissionsForRoles(["customer"]).size).toBe(0);
  });

  it("الأدوار محفوظة دون حذف أو دمج (مع دورَي المبيعات والمبرمج)", () => {
    expect(Object.keys(ROLES).sort()).toEqual(
      ["accountant", "admin", "customer", "customer_manager", "developer", "manager", "sales", "system_admin", "warehouse"],
    );
  });


  it("لا دور غير إداري يملك صلاحيات حساسة (المطور/الإعدادات/الأدوار)", () => {
    const sensitive: PermissionKey[] = [
      "devai.view", "devai.approve", "devai.settings.manage",
      "settings.manage", "appearance.manage", "users.roles.manage",
      "onyx.manage", "onyx.rotate", "import.run", "audit.view", "errors.view",
    ];
    for (const role of ["manager", "warehouse", "accountant", "customer_manager", "customer"] as const) {
      for (const p of sensitive) {
        expect(ROLE_PERMISSIONS[role].includes(p), `${role} must not have ${p}`).toBe(false);
      }
    }
  });

  it("كل صلاحية موثقة في خريطة التنفيذ تشير إلى صلاحية موجودة", () => {
    for (const key of Object.keys(PERMISSION_ENFORCEMENT)) {
      expect(ALL_PERMISSIONS).toContain(key as PermissionKey);
    }
  });

  it("العمليات الحساسة الأساسية موثقة بآلية تنفيذ خادمية", () => {
    const mustBeEnforced: PermissionKey[] = [
      "products.edit", "prices.edit", "stock.edit", "orders.manage",
      "users.manage", "import.run", "settings.manage", "customers.manage",
      "devai.approve", "onyx.rotate",
    ];
    for (const p of mustBeEnforced) expect(PERMISSION_ENFORCEMENT[p], p).toBeTruthy();
  });

  it("صلاحيات الأدوار التشغيلية لا تتوسع عن نطاق عملها", () => {
    expect(permissionsForRoles(["warehouse"]).has("prices.edit")).toBe(false);
    expect(permissionsForRoles(["accountant"]).has("products.edit")).toBe(false);
    expect(permissionsForRoles(["customer_manager"]).has("orders.manage")).toBe(false);
    expect(permissionsForRoles(["manager"]).has("users.manage")).toBe(false);
  });
});
