/** Shared Core — المصادقة والصلاحيات (Authentication + RBAC). */
export { AuthProvider, useAuth } from "@/hooks/use-auth";
export type { Profile, Tier, AppRole } from "@/hooks/use-auth";
export { usePermissions } from "@/hooks/use-permissions";
export type { NavGroup } from "@/hooks/use-permissions";
export { requirePermission, requireAnyPermission } from "@/lib/rbac-guard";
