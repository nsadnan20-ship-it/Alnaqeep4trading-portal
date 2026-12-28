import { Link } from "@tanstack/react-router";
import { Plus, ClipboardList, Users, Brain, Zap, MonitorSmartphone, History } from "lucide-react";
import { usePermissions } from "@/hooks/use-permissions";

import type { PermissionKey } from "@/lib/registry/permissions";

type Action = { to: string; label: string; icon: any; permission: PermissionKey };

const ACTIONS: Action[] = [
  { to: "/admin/orders", label: "الطلبات الجديدة", icon: ClipboardList, permission: "orders.view" },
  { to: "/admin/catalog", label: "إضافة صنف", icon: Plus, permission: "products.create" },
  { to: "/admin/customers", label: "إضافة عميل", icon: Users, permission: "customers.view" },
  { to: "/admin/ai/assistant", label: "المساعد الذكي", icon: Brain, permission: "ai.view" },
  { to: "/admin/restore", label: "استعادة النظام", icon: History, permission: "settings.manage" },
];


/** إجراءات سريعة موحدة عبر لوحة التحكم — مصدرها الصلاحيات المركزية. */
export function QuickActions() {
  const { can } = usePermissions();
  const items = ACTIONS.filter((a) => can(a.permission));
  const showWorkspace = can("orders.view");
  if (!items.length && !showWorkspace) return null;

  return (
    <div className="flex flex-wrap items-center gap-3 sm:justify-between">
      <div className="flex min-w-0 items-center gap-2 flex-wrap">
        <span className="text-xs text-muted-foreground flex items-center gap-1 font-semibold">
          <Zap className="w-3.5 h-3.5" /> إجراءات سريعة
        </span>
        {items.map(({ to, label, icon: Icon }) => (
          <Link
            key={to + label}
            to={to as any}
            className="text-xs font-semibold rounded-full border bg-card hover:bg-muted px-3 py-1.5 flex items-center gap-1.5 transition"
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </Link>
        ))}
      </div>

      {showWorkspace && (
        <Link
          to="/admin/workspace"
          className="shrink-0 flex items-center gap-2 rounded-full bg-primary text-primary-foreground px-4 min-h-11 text-sm font-extrabold shadow-card hover:opacity-90 active:scale-[0.98] transition"
        >
          <MonitorSmartphone className="w-4 h-4 shrink-0" />
          <span className="truncate">مساحة عمل المدير</span>
        </Link>
      )}
    </div>
  );
}
