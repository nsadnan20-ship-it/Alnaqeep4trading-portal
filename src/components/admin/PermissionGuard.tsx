/**
 * حارس الصلاحيات في الواجهة — طبقة تجربة استخدام فقط.
 * الحماية الفعلية في RLS و `require_permission()` بطبقة الخادم؛
 * هذا المكوّن يمنع فقط عرض شاشة لا يملك المستخدم صلاحيتها.
 */
import { type ReactNode, useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import type { PermissionKey } from "@/lib/registry/permissions";
import { ShieldAlert } from "lucide-react";

interface Props {
  /** يكفي امتلاك أي صلاحية من القائمة */
  permission: PermissionKey | PermissionKey[];
  children: ReactNode;
  /** إعادة التوجيه بدل عرض رسالة المنع */
  redirectTo?: string;
}

export function PermissionGuard({ permission, children, redirectTo }: Props) {
  const perms = Array.isArray(permission) ? permission : [permission];
  const { user, loading } = useAuth();
  const { canAny, loading: permLoading } = usePermissions();
  const nav = useNavigate();
  const allowed = canAny(...perms);

  useEffect(() => {
    if (loading || permLoading) return;
    if (!user) nav({ to: "/auth", replace: true });
    else if (!allowed && redirectTo) nav({ to: redirectTo, replace: true });
  }, [loading, permLoading, user, allowed, redirectTo, nav]);

  if (loading || permLoading || !user) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">جارٍ التحقق...</div>;
  }

  if (!allowed) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-center px-6">
        <ShieldAlert className="h-10 w-10 text-muted-foreground" />
        <h1 className="text-lg font-bold">لا تملك صلاحية الوصول لهذه الصفحة</h1>
        <p className="text-sm text-muted-foreground">
          الصلاحية المطلوبة: {perms.join(" أو ")} — تواصل مع مدير النظام لمنحك الصلاحية.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
