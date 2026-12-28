/**
 * تذكّر رقم هاتف العميل محليًا بعد أول دخول ناجح من جهاز معتمد.
 * لا تُحفظ كلمة المرور إطلاقًا — فقط الرقم ومعرّف الجهاز للتحقق من التطابق.
 */
import { getDeviceId } from "@/lib/device-id";

const KEY_PHONE = "alamri_known_phone";
const KEY_DEVICE = "alamri_known_device";

export interface RememberedUser {
  phone: string;
  masked: string;
}

/** إخفاء وسط الرقم: 777****51 */
export function maskPhone(phone: string): string {
  const p = phone.replace(/\D/g, "");
  if (p.length <= 5) return p;
  const head = p.slice(0, 3);
  const tail = p.slice(-2);
  return `${head}${"*".repeat(Math.max(2, p.length - 5))}${tail}`;
}

export async function rememberUser(phone: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY_PHONE, phone);
    localStorage.setItem(KEY_DEVICE, await getDeviceId());
  } catch {
    /* ignore */
  }
}

export function forgetUser() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(KEY_PHONE);
    localStorage.removeItem(KEY_DEVICE);
  } catch {
    /* ignore */
  }
}

/** يُرجع المستخدم المحفوظ فقط إذا كان الجهاز الحالي هو نفسه الجهاز المعتمد. */
export async function getRememberedUser(): Promise<RememberedUser | null> {
  if (typeof window === "undefined") return null;
  try {
    const phone = localStorage.getItem(KEY_PHONE);
    const device = localStorage.getItem(KEY_DEVICE);
    if (!phone || !device) return null;
    if (device !== (await getDeviceId())) return null;
    return { phone, masked: maskPhone(phone) };
  } catch {
    return null;
  }
}
