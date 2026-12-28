/**
 * حراسة العمليات الحسّاسة أثناء الانقطاع.
 * لا يُسمح دون اتصال بـ: اعتماد الأسعار، تعديل الصلاحيات، حذف السجلات،
 * أو تأكيد الطلب نهائيًا — تُحفظ كمسودّة حتى عودة الاتصال والتحقق من الصلاحية.
 */
import { toast } from "sonner";

export const OFFLINE_MESSAGE = "لا يوجد اتصال بالإنترنت — تم حفظ عملك وسيُستأنف تلقائيًا";

export type SensitiveAction =
  | "pricing.apply"
  | "permissions.update"
  | "record.delete"
  | "order.confirm";

const LABELS: Record<SensitiveAction, string> = {
  "pricing.apply": "اعتماد الأسعار",
  "permissions.update": "تعديل الصلاحيات",
  "record.delete": "حذف السجلات",
  "order.confirm": "تأكيد الطلب نهائيًا",
};

export function isOnline(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

/**
 * يمنع تنفيذ العملية الحسّاسة دون اتصال ويُعلم المستخدم بأن العمل محفوظ كمسودّة.
 * @returns true إذا كان التنفيذ مسموحًا الآن.
 */
export function guardSensitive(action: SensitiveAction): boolean {
  if (isOnline()) return true;
  toast.warning(`${LABELS[action]} يتطلب اتصالًا — تم حفظ العمل كمسودّة وسيُستكمل عند عودة الاتصال`);
  return false;
}
