import { useEffect, useState } from "react";
import { Download, CheckCircle2, Loader2 } from "lucide-react";
import { precacheCoreAssets } from "@/lib/pwa";

const INSTALLED_KEY = "pwa-installed-ack";
const IOS_DISMISS_KEY = "pwa-ios-prompt-dismissed";

function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (window.navigator as any).standalone === true
  );
}

function isIOS() {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
}

type Phase = "welcome" | "installing" | "done";

/**
 * تجربة تثبيت احترافية لتطبيق «العامري»:
 * ترحيب → شاشة تحميل تغطي الشاشة أثناء التثبيت وتحميل الموارد → تأكيد النجاح.
 */
export default function InstallPrompt() {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("welcome");
  const [deferred, setDeferred] = useState<any>(null);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isStandalone()) return;

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferred(e);
      setOpen(true);
    };
    window.addEventListener("beforeinstallprompt", handler);

    const onInstalled = () => {
      localStorage.setItem(INSTALLED_KEY, "1");
      setDeferred(null);
      setOpen(true);
      setPhase("installing");
      void finish();
    };
    window.addEventListener("appinstalled", onInstalled);

    // iOS لا يدعم beforeinstallprompt — نعرض إرشادات التثبيت اليدوي مرة واحدة فقط،
    // ويمكن للزائر تجاهلها ومتابعة التسوّق.
    let t: number | undefined;
    if (isIOS() && localStorage.getItem(IOS_DISMISS_KEY) !== "1") {
      t = window.setTimeout(() => {
        setIos(true);
        setOpen(true);
      }, 1500);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", onInstalled);
      if (t) window.clearTimeout(t);
    };
  }, []);

  const finish = async () => {
    // تحميل الموارد الأساسية في الخلفية قبل إظهار رسالة النجاح.
    await Promise.race([
      precacheCoreAssets(),
      new Promise((r) => setTimeout(r, 6000)),
    ]);
    await new Promise((r) => setTimeout(r, 800));
    setPhase("done");
  };

  if (!open) return null;

  const iosOnly = ios && !deferred;

  const dismiss = () => {
    if (iosOnly) {
      try {
        localStorage.setItem(IOS_DISMISS_KEY, "1");
      } catch {
        /* ignore */
      }
    }
    setOpen(false);
  };

  const install = async () => {
    // على iOS لا يوجد تثبيت برمجي — الإرشادات فقط، بلا ادّعاء نجاح.
    if (iosOnly) {
      dismiss();
      return;
    }
    setPhase("installing");
    try {
      if (deferred) {
        await deferred.prompt();
        await deferred.userChoice;
        setDeferred(null);
      }
    } catch {
      /* ignore */
    }
    await finish();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-[3px] p-4"
      dir="rtl"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md bg-card border rounded-3xl shadow-card p-6 animate-in fade-in zoom-in-95 duration-300 text-center">
        <img
          src="/logo-full.png"
          alt="شعار العامري لتجارة المواد الغذائية"
          className="mx-auto h-16 w-auto object-contain"
        />

        {phase === "welcome" && (
          <>
            <h2 className="mt-4 text-lg font-extrabold">مرحبًا بك في تطبيق العامري</h2>
            <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
              للحصول على أفضل أداء وتجربة استخدام، يُرجى تثبيت التطبيق على جهازك.
            </p>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              بعد التثبيت ستتمكن من الوصول إليه مباشرة من الشاشة الرئيسية أو قائمة التطبيقات، وسيعمل
              كتطبيق مستقل بسرعة واستقرار أعلى.
            </p>

            {iosOnly ? (
              <div className="mt-4 rounded-2xl border border-dashed p-3 text-xs text-right space-y-1">
                <div className="font-bold">طريقة التثبيت على iPhone (Safari):</div>
                <div>1. افتح قائمة «مشاركة».</div>
                <div>2. اختر «إضافة إلى الشاشة الرئيسية».</div>
              </div>
            ) : null}

            <button
              onClick={install}
              className="mt-5 w-full h-12 rounded-xl bg-primary text-primary-foreground font-extrabold text-sm flex items-center justify-center gap-2"
            >
              {iosOnly ? "فهمت" : (<><Download className="w-4 h-4" /> تثبيت التطبيق</>)}
            </button>
            {iosOnly ? (
              <button
                onClick={dismiss}
                className="mt-2 w-full h-11 rounded-xl border font-bold text-sm text-muted-foreground"
              >
                متابعة التسوّق بدون تثبيت
              </button>
            ) : null}
          </>
        )}

        {phase === "installing" && (
          <>
            <div className="mt-5 flex justify-center">
              <Loader2 className="w-10 h-10 text-primary animate-spin" />
            </div>
            <h2 className="mt-4 text-lg font-extrabold">📲 جاري تثبيت تطبيق العامري...</h2>
            <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
              يرجى الانتظار، يتم تجهيز التطبيق على جهازك للحصول على أفضل أداء.
            </p>
            <p className="mt-2 text-sm font-bold">يرجى عدم إغلاق هذه الصفحة حتى يكتمل التثبيت.</p>
            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full w-1/3 rounded-full bg-primary animate-[marquee_1.2s_linear_infinite]" />
            </div>
            <button
              disabled
              className="mt-5 w-full h-12 rounded-xl bg-primary/50 text-primary-foreground font-extrabold text-sm cursor-not-allowed"
            >
              جاري التثبيت...
            </button>
          </>
        )}

        {phase === "done" && (
          <>
            <div className="mt-5 mx-auto w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-primary" />
            </div>
            <h2 className="mt-4 text-lg font-extrabold">✅ تم تثبيت تطبيق العامري بنجاح</h2>
            <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
              يمكنك الآن فتح التطبيق مباشرة من الشاشة الرئيسية أو قائمة التطبيقات والاستمتاع بأفضل
              أداء وتجربة استخدام.
            </p>
            <button
              onClick={() => setOpen(false)}
              className="mt-5 w-full h-12 rounded-xl bg-primary text-primary-foreground font-extrabold text-sm"
            >
              فتح التطبيق
            </button>
          </>
        )}
      </div>
    </div>
  );
}
