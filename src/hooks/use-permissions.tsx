/**
 * hook الصلاحيات المركزي — يعتمد على سجل الصلاحيات فقط.
 */
import { useMemo } from "react";
import { useAuth } from "@/hooks/use-auth";
import { permissionsForRoles, type PermissionKey } from "@/lib/registry/permissions";
import { SIDEBAR_PAGES, PAGES, pageProduct, type PageDef } from "@/lib/registry/pages";
import { MODULES, type ModuleDef } from "@/lib/registry/modules";
import { activeProductMode, isScopeActive } from "@/lib/registry/products";

export interface NavGroup {
  module: ModuleDef;
  pages: PageDef[];
}

export function usePermissions() {
  const { roles, loading } = useAuth();
  const set = useMemo(() => permissionsForRoles(roles), [roles]);

  return useMemo(() => {
    const mode = activeProductMode();
    const can = (perm: PermissionKey) => set.has(perm);
    const canAny = (...perms: PermissionKey[]) => perms.some(can);
    const canAll = (...perms: PermissionKey[]) => perms.every(can);
    // Program 1: الصفحة متاحة إذا كانت ضمن المنتج الفعّال وضمن صلاحيات المستخدم.
    const inProduct = (page: PageDef) => isScopeActive(pageProduct(page), mode);
    const canPage = (page: PageDef) => inProduct(page) && can(page.permission);
    const sidebarPages = SIDEBAR_PAGES.filter(canPage);

    // القائمة الجانبية مجمّعة حسب وحدات ERP — مصدرها السجل المركزي فقط.
    const navGroups: NavGroup[] = MODULES
      .filter((m) => m.enabled && isScopeActive(m.product, mode))
      .sort((a, b) => a.order - b.order)
      .map((module) => ({
        module,
        pages: sidebarPages
          .filter((p) => p.module === module.id)
          .sort((a, b) => a.order - b.order),
      }))
      .filter((g) => g.pages.length > 0);


    return {
      loading,
      permissions: set,
      can, canAny, canAll, canPage,
      /** وضع المنتج الفعّال للحزمة (Program 1). */
      product: mode,
      inProduct,
      sidebarPages,
      navGroups,
      accessiblePages: PAGES.filter(canPage),
    };

  }, [set, loading]);
}
