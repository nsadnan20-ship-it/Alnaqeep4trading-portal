import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useMemo, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { AuthProvider } from "../hooks/use-auth";
import { CartProvider } from "../hooks/use-cart";
import { Toaster } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { registerPWA } from "@/lib/pwa";
import { installGlobalErrorLogger, logError } from "@/lib/error-logger";
import { useApplyAppTheme } from "@/lib/theme";
import { useAppExitGuard } from "@/lib/ux/exit-guard";
import OfflineBanner from "@/components/offline/OfflineBanner";
import NativeBackGuard from "@/components/mobile/NativeBackGuard";
import { installSyncEngine, setSyncAuthGate } from "@/lib/offline/sync-queue";
import { registerOfflineHandlers } from "@/lib/offline/handlers";
import { rememberLastRoute } from "@/lib/offline/use-draft";
import { installKeyboardNav } from "@/lib/ux/keyboard-nav";
import { classifyAppError } from "@/lib/errors/app-error";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4" dir="rtl">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-primary">404</h1>
        <h2 className="mt-4 text-xl font-semibold">الصفحة غير موجودة</h2>
        <p className="mt-2 text-sm text-muted-foreground">الصفحة التي تبحث عنها غير متوفرة.</p>
        <div className="mt-6">
          <Link to="/" className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
            العودة للرئيسية
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  const classified = useMemo(() => classifyAppError(error), [error]);

  useEffect(() => {
    void logError({
      message: `Root boundary: ${classified.kind}`,
      stack: error instanceof Error ? error.stack : undefined,
      source: "react_error_boundary",
      meta: {
        name: error instanceof Error ? error.name : typeof error,
        referenceId: classified.referenceId,
        kind: classified.kind,
        status: classified.status,
        code: classified.code,
      },
    });
  }, [classified, error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4" dir="rtl">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">تعذّر إكمال عرض الصفحة</h1>
        <p className="mt-2 text-sm text-muted-foreground">{classified.message}</p>
        <p className="mt-2 text-xs text-muted-foreground">
          مرجع الدعم: <span dir="ltr">{classified.referenceId}</span>
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => { router.invalidate(); reset(); }}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            إعادة المحاولة
          </button>
          <a href="/" className="rounded-md border border-input bg-background px-4 py-2 text-sm font-medium hover:bg-accent">
            الرئيسية
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" },
      { title: "بوابة العامري الذكية" },
      { name: "description", content: "بوابة العامري الذكية — الطلبات والأصناف والأسعار والعملاء مع تحليل ذكي للبيانات الداخلية." },
      { name: "theme-color", content: "#0e8fa3" },
      { name: "application-name", content: "بوابة العامري الذكية" },
      { name: "apple-mobile-web-app-title", content: "بوابة العامري الذكية" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "msapplication-TileColor", content: "#0e8fa3" },
      { name: "msapplication-TileImage", content: "/icon-512.png" },
      { property: "og:title", content: "بوابة العامري الذكية" },
      { property: "og:description", content: "الطلبات والمخزون والأسعار والعملاء في تطبيق واحد مع تحليل ذكي للبيانات الداخلية." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      // الخط مستضاف محليًا داخل النطاق (لا نطاقات خارجية ولا DNS/TLS إضافي).
      { rel: "preload", as: "font", type: "font/woff2", href: "/fonts/tajawal-400-ar.woff2", crossOrigin: "anonymous" },
      { rel: "preload", as: "font", type: "font/woff2", href: "/fonts/tajawal-700-ar.woff2", crossOrigin: "anonymous" },


    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    registerPWA();

    // الحفظ والاستمرار التلقائي عند الانقطاع — يعمل لكل المستخدمين وفي كل الشاشات.
    registerOfflineHandlers();
    let hasSession = false;
    setSyncAuthGate(() => hasSession);
    supabase.auth.getSession().then(({ data }) => { hasSession = !!data.session; });
    const stopSync = installSyncEngine();
    const stopRoute = router.subscribe("onResolved", () => {
      rememberLastRoute(window.location.pathname + window.location.search);
      // حماية الشاشة الأصلية (FLAG_SECURE) — تُضبط تلقائيًا لكل مسار، بصمت.
      void import("@/lib/security/screen-protection").then(({ applyScreenProtection }) =>
        applyScreenProtection(window.location.pathname),
      );
    });
    installGlobalErrorLogger();
    // التنقل السريع بلوحة المفاتيح (Enter = الخانة الأسفل) في جميع الشاشات.
    const stopKbNav = installKeyboardNav();
    import("@/lib/screen-guard").then(({ installScreenGuard }) => installScreenGuard());
    void import("@/lib/security/screen-protection").then(({ applyScreenProtection }) =>
      applyScreenProtection(window.location.pathname),
    );

    // إدارة الجلسة: جلسة مطلقة مدتها 12 ساعة من لحظة تسجيل الدخول
    let stopIdle: (() => void) | undefined;
    import("@/lib/session-timeout").then(({ installSessionTimeout, ensureSessionStarted, isSessionExpired, markExpiredNotice }) => {
      const forceOut = async () => {
        await supabase.auth.signOut();
        const { toast } = await import("sonner");
        toast.info("انتهت جلستك، يرجى تسجيل الدخول مجددًا");
        router.navigate({ to: "/auth", replace: true });
      };
      supabase.auth.getSession().then(async ({ data }) => {
        if (!data.session) return;
        ensureSessionStarted();
        if (isSessionExpired()) {
          markExpiredNotice();
          await forceOut();
          return;
        }
        stopIdle = installSessionTimeout(forceOut);
      });
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      // المسودّات والعمليات المعلّقة تبقى محفوظة، لكن لا تُزامَن إلا بجلسة صالحة.
      hasSession = event !== "SIGNED_OUT";
      import("@/lib/session-timeout").then(({ startSession, clearSessionMarker }) => {
        if (event === "SIGNED_IN") startSession();
        if (event === "SIGNED_OUT") clearSessionMarker();
      });
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });

    return () => { stopIdle?.(); stopSync(); stopRoute(); stopKbNav(); sub.subscription.unsubscribe(); };
  }, [queryClient, router]);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeSync />
      <ExitGuardSync />
      <AuthProvider>
        <CartProvider>
          <OfflineBanner />
          <NativeBackGuard />
          <Outlet />
          <Toaster position="top-center" richColors />
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function ThemeSync() {
  useApplyAppTheme();
  return null;
}

/** حارس مغادرة التطبيق المركزي — المرحلة السابعة (بند 14). */
function ExitGuardSync() {
  useAppExitGuard();
  return null;
}
