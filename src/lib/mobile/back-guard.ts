/**
 * زر الرجوع في تطبيق الهاتف (Android) — تأكيد الخروج.
 * ------------------------------------------------------
 * داخل الشاشة الرئيسية: ضغطة أولى تعرض نافذة «هل أنت متأكد أنك تريد الخروج؟»
 * وضغطة ثانية خلال ثانيتين تُنهي التطبيق مباشرة. خارج الشاشة الرئيسية يعمل
 * الزر كرجوع عادي في سجل التصفح. لا أثر لهذا الملف على نسخة الويب.
 */
export type ExitPrompt = () => void;

const HOME_ROUTES = ["/", "/shop", "/admin", "/auth"];

let installed = false;
let lastPress = 0;

export function isHomeRoute(path: string): boolean {
  return HOME_ROUTES.includes(path.replace(/\/+$/, "") || "/");
}

/**
 * تركيب حارس زر الرجوع. يُرجع دالة إزالة.
 * @param askExit دالة عرض نافذة التأكيد.
 */
export async function installBackGuard(askExit: ExitPrompt): Promise<() => void> {
  if (typeof window === "undefined" || installed) return () => undefined;
  let CapApp: typeof import("@capacitor/app").App;
  try {
    const mod = await import("@capacitor/app");
    CapApp = mod.App;
  } catch {
    return () => undefined;
  }
  installed = true;

  const handle = await CapApp.addListener("backButton", ({ canGoBack }) => {
    if (canGoBack && !isHomeRoute(window.location.pathname)) {
      window.history.back();
      return;
    }
    const now = Date.now();
    if (now - lastPress < 2000) {
      void CapApp.exitApp();
      return;
    }
    lastPress = now;
    askExit();
  });

  return () => {
    installed = false;
    void handle.remove();
  };
}
