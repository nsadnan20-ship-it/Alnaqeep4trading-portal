/**
 * جلسة واحدة نشطة لكل حساب.
 * ------------------------------------
 * مفتاح الجلسة ثابت لكل جهاز/متصفح ويُخزَّن في localStorage، فلا يتغيّر عند
 * تحديث الصفحة أو فتح تبويب جديد أو إعادة تشغيل التطبيق — هذا يمنع الطرد
 * الوهمي «تم تسجيل الدخول من جهاز آخر». فقط جهاز مختلف فعليًا يُنشئ مفتاحًا
 * جديدًا ويطالب بالجلسة.
 */
import { supabase } from "@/integrations/supabase/client";

const KEY = "alamri.session.key";

/** مفتاح ثابت لهذا الجهاز (يُحفظ محليًا ويُعاد استخدامه دائمًا). */
export function localSessionKey(): string {
  if (typeof window === "undefined") return "";
  let k: string | null = null;
  try { k = localStorage.getItem(KEY); } catch { /* تخزين محجوب */ }
  if (!k) {
    // ترحيل المفتاح القديم من sessionStorage إن وُجد حتى لا يُطرد المستخدم الحالي.
    try { k = sessionStorage.getItem(KEY); } catch { /* ignore */ }
  }
  if (!k) k = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  try { localStorage.setItem(KEY, k); } catch { /* ignore */ }
  return k;
}

function deviceLabel(): string {
  if (typeof navigator === "undefined") return "unknown";
  return navigator.userAgent.slice(0, 120);
}

/** مطالبة بالجلسة النشطة لهذا الجهاز (تُبطل جلسات الأجهزة الأخرى). */
export async function claimActiveSession(): Promise<void> {
  const key = localSessionKey();
  if (!key) return;
  await supabase.rpc("claim_active_session", { _session_key: key, _device_label: deviceLabel() });
}

/**
 * true إذا كانت جلسة هذا الجهاز ما زالت هي المعتمدة.
 * أي حالة غير مؤكدة (خطأ شبكة، لا صف، مفتاح فارغ) تُعتبر «نشطة» حتى لا يُطرد
 * المستخدم بالخطأ.
 */
export async function isSessionStillActive(userId: string): Promise<boolean> {
  const key = localSessionKey();
  if (!key) return true;
  const { data, error } = await supabase
    .from("active_sessions")
    .select("session_key")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return true; // لا نُخرج المستخدم بسبب خطأ شبكة
  const remote = (data as any)?.session_key as string | undefined;
  if (!remote) return true;
  return remote === key;
}
