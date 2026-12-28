/**
 * <Can> — بوابة عرض عناصر الواجهة حسب الصلاحيات المركزية.
 * أي زر (إضافة/تعديل/حذف/تصدير/استيراد/مزامنة/اعتماد/رفض) يُلف بهذا المكون.
 */
import type { ReactNode } from "react";
import { usePermissions } from "@/hooks/use-permissions";
import type { PermissionKey } from "@/lib/registry/permissions";

interface CanProps {
  /** صلاحية واحدة أو أكثر */
  perm: PermissionKey | PermissionKey[];
  /** true = يجب توفر كل الصلاحيات (افتراضي: أي واحدة) */
  all?: boolean;
  children: ReactNode;
  fallback?: ReactNode;
}

export function Can({ perm, all, children, fallback = null }: CanProps) {
  const { canAll, canAny } = usePermissions();
  const list = Array.isArray(perm) ? perm : [perm];
  const ok = all ? canAll(...list) : canAny(...list);
  return <>{ok ? children : fallback}</>;
}
