import { supabase } from "@/integrations/supabase/client";

/**
 * قناة التدقيق الموحدة — المرحلة الأولى، أمر التنفيذ الرابع.
 * لم يعد العميل يكتب في `audit_logs` مباشرة (تم سحب صلاحية INSERT).
 * كل حدث يمر عبر `log_audit_event` التي تشتق الفاعل من الجلسة الخادمية،
 * فلا يمكن انتحال `actor_id` أو `actor_name`، وتُنقّى الحقول الحساسة.
 */
export async function logAudit(
  action: string,
  entity: string,
  entity_id?: string,
  meta?: Record<string, unknown>,
) {
  try {
    const { error } = await supabase.rpc("log_audit_event" as any, {
      _action: action,
      _entity: entity,
      _entity_id: entity_id ?? null,
      _meta: (meta ?? null) as any,
    });
    if (error && import.meta.env.DEV) console.warn("[audit]", error.message);
  } catch {
    // التدقيق لا يجب أن يُسقط العملية الأصلية أبدًا
  }
}
