/**
 * حارس الصلاحيات في طبقة الخادم (Server-side RBAC guard)
 * ------------------------------------------------------
 * كل عملية حساسة داخل server function تمر من هنا.
 * المرجع النهائي هو قاعدة البيانات: `require_permission()` تتحقق من
 * جدولي `role_permissions` و `permission_registry`، وتسجّل محاولات الرفض
 * في `audit_logs` و `security_rate_events` قبل رفع الاستثناء.
 *
 * ملاحظة: هذا الملف لا يحتوي أي أسرار — يستدعي RPC عبر جلسة المستخدم فقط.
 */

import type { PermissionKey } from "@/lib/registry/permissions";

interface AuthedContext {
  supabase: { rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }> };
  userId: string;
}

/** يرفع استثناء `forbidden` إن لم يملك المستخدم الصلاحية. */
export async function requirePermission(
  context: AuthedContext,
  permission: PermissionKey,
  operation?: string,
): Promise<void> {
  const { error } = await context.supabase.rpc("require_permission", {
    _perm: permission,
    _context: operation ?? null,
  });
  if (error) throw new Error("forbidden");
}

/** يقبل المرور إذا امتلك المستخدم أيًا من الصلاحيات المعطاة. */
export async function requireAnyPermission(
  context: AuthedContext,
  permissions: PermissionKey[],
  operation?: string,
): Promise<void> {
  for (const p of permissions) {
    const { data, error } = await context.supabase.rpc("has_permission", {
      _uid: context.userId,
      _perm: p,
    });
    if (!error && data === true) return;
  }
  // تسجيل الرفض عبر الصلاحية الأولى ثم رفع الاستثناء
  await requirePermission(context, permissions[0], operation);
}
