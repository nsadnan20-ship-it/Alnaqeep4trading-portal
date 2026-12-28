import { Link, useLocation } from "@tanstack/react-router";
import { ChevronLeft, Home } from "lucide-react";
import { matchPage } from "@/lib/registry/pages";
import { MODULE_BY_ID } from "@/lib/registry/modules";

/**
 * مسار التنقل الموحد (Breadcrumb) — يعتمد كليًا على السجل المركزي.
 */
export function AdminBreadcrumb() {
  const loc = useLocation();
  const page = matchPage(loc.pathname);
  if (!page) return null;
  const module = MODULE_BY_ID[page.module];
  const isRoot = page.route === "/admin";

  return (
    <nav aria-label="مسار التنقل" className="flex items-center gap-1 text-xs text-muted-foreground mb-3 flex-wrap">
      <Link to="/admin" className="flex items-center gap-1 hover:text-primary font-semibold">
        <Home className="w-3.5 h-3.5" /> لوحة التحكم
      </Link>
      {!isRoot && (
        <>
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>{module?.name}</span>
          <ChevronLeft className="w-3.5 h-3.5" />
          <span className="text-foreground font-semibold">{page.name}</span>
        </>
      )}
    </nav>
  );
}
