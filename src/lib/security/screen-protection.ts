/**
 * الإعداد المركزي لحماية الشاشة (Screen Protection) — بوابة العامري الذكية.
 *
 * التنفيذ الفعلي للحماية في الطبقة الأصلية:
 *  - Android: FLAG_SECURE (منع Screenshot وتسجيل الشاشة وإخفاء المحتوى في Recent Apps).
 *  - iOS: تمويه المحتوى في App Switcher وأثناء تسجيل الشاشة (قيود Apple).
 *
 * هذا الملف مجرد إعداد + جسر. لا يعرض أي رسالة أو عنصر واجهة للمستخدم.
 * الافتراضي: الحماية مفعّلة على كل الشاشات؛ الاستثناءات فقط للشاشات العامة أدناه.
 */

/** المفتاح العام: يمكن إيقاف الحماية كليًا مستقبليًا من هنا فقط. */
export const SCREEN_PROTECTION_ENABLED = true;

/** شاشات عامة لا تحتوي بيانات تجارية/مالية/إدارية — الحماية اختيارية فيها. */
export const PUBLIC_ROUTES: readonly string[] = ["/", "/auth", "/reset-password", "/join", "/demo"];

/** هل يجب تفعيل الحماية لهذا المسار؟ (كل ما عدا الشاشات العامة = محمي). */
export function isProtectedRoute(pathname: string): boolean {
  if (!SCREEN_PROTECTION_ENABLED) return false;
  const p = (pathname || "/").split("?")[0].replace(/\/+$/, "") || "/";
  return !PUBLIC_ROUTES.some((r) => (r === "/" ? p === "/" : p === r || p.startsWith(r + "/")));
}

type NativePlugin = { setEnabled: (o: { enabled: boolean }) => Promise<void> };

function nativePlugin(): NativePlugin | null {
  if (typeof window === "undefined") return null;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: Record<string, unknown> } }).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return (cap.Plugins?.["ScreenProtection"] as NativePlugin | undefined) ?? null;
}

let last: boolean | null = null;

/** يطبّق الحماية الأصلية لهذا المسار (لا شيء يحدث في المتصفح العادي). */
export async function applyScreenProtection(pathname: string): Promise<void> {
  const plugin = nativePlugin();
  if (!plugin) return;
  const enabled = isProtectedRoute(pathname);
  if (enabled === last) return;
  last = enabled;
  try {
    await plugin.setEnabled({ enabled });
  } catch {
    /* صامت — لا تنبيهات ولا تأثير على أي وظيفة أخرى */
  }
}
