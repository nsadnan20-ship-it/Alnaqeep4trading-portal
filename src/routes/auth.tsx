import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Eye, EyeOff, Fingerprint, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { phoneToEmail, normalizePhone } from "@/lib/tiers";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { useEffect } from "react";
import { consumeExpiredNotice, startSession } from "@/lib/session-timeout";
import { getRememberedUser, rememberUser, forgetUser, type RememberedUser } from "@/lib/remembered-user";
import { biometricUnlock, disableBiometric, enableBiometric, isBiometricEnabled, isBiometricSupported } from "@/lib/biometric";
import { classifyAppError } from "@/lib/errors/app-error";
import { logError } from "@/lib/error-logger";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "تسجيل الدخول | بوابة العامري" }] }),
  component: AuthPage,
});

/** الوجهة الافتراضية بعد الدخول: لوحة التحكم لحسابات الإدارة، والمتجر لغيرهم. */
async function landingForUser(userId: string): Promise<"/admin" | "/shop"> {
  const { data } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", ["admin", "system_admin"]);
  return (data?.length ?? 0) > 0 ? "/admin" : "/shop";
}

function AuthPage() {
  const nav = useNavigate();
  const { user, loading, isAdmin } = useAuth();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [expired, setExpired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [known, setKnown] = useState<RememberedUser | null>(null);
  const [checkedDevice, setCheckedDevice] = useState(false);
  const [bioSupported, setBioSupported] = useState(false);
  const [bioReady, setBioReady] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [bioOptIn, setBioOptIn] = useState(false);

  useEffect(() => {
    setExpired(consumeExpiredNotice());
    getRememberedUser().then((u) => {
      setKnown(u);
      setCheckedDevice(true);
    });
    setBioReady(isBiometricEnabled());
    isBiometricSupported().then(setBioSupported);
  }, []);

  useEffect(() => {
    if (!loading && user) nav({ to: isAdmin ? "/admin" : "/shop", replace: true });
  }, [user, isAdmin, loading, nav]);

  const compact = !!known;

  const useAnotherNumber = () => {
    forgetUser();
    setKnown(null);
    setPhone("");
    setPassword("");
    setError(null);
  };

  const signIn = async (rawPhone: string, pass: string, viaBiometric = false) => {
    setError(null);
    setExpired(false);
    const p = normalizePhone(rawPhone);
    if (p.length < 7) { setError("رقم هاتف غير صالح"); return; }
    if (pass.length < 6) { setError("كلمة المرور 6 أحرف على الأقل"); return; }
    setBusy(true);
    const password = pass;

    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({ email: phoneToEmail(p), password });
      if (signInError) {
        const classified = classifyAppError(signInError, { operation: "auth.signIn" });
        // لا نمسح اعتماد البصمة عند انقطاع الإنترنت أو توقف الخادم؛
        // يُلغى فقط عندما يؤكد مزود المصادقة صراحةً أن الاعتماد غير صحيح.
        if (viaBiometric && classified.kind === "invalid_credentials") disableBiometric();
        setBioReady(isBiometricEnabled());
        setError(
          viaBiometric && classified.kind === "invalid_credentials"
            ? "تعذّر الدخول بالبصمة — أدخل كلمة المرور مرة واحدة لإعادة التفعيل"
            : classified.message,
        );
        void logError({
          message: `Authentication failure: ${classified.kind}`,
          source: "auth.signIn",
          meta: {
            referenceId: classified.referenceId,
            kind: classified.kind,
            status: classified.status,
            code: classified.code,
          },
        });
        return;
      }

      // حساب واحد = جهاز واحد. الجلسات غير المعتمدة تُنهى فورًا.
      const { verifyDevice } = await import("@/lib/device-guard");
      const check = await verifyDevice();
      if (check === "blocked") {
        await supabase.auth.signOut();
        setBlocked(true);
        return;
      }
      if (check === "error" || check === "no_session") {
        await supabase.auth.signOut();
        const classified = classifyAppError(
          { status: 503, message: "Device verification unavailable" },
          { operation: "auth.verifyDevice" },
        );
        setError(classified.message);
        void logError({
          message: `Device verification failure: ${check}`,
          source: "auth.verifyDevice",
          meta: { referenceId: classified.referenceId, kind: classified.kind },
        });
        return;
      }
      startSession();
      await rememberUser(p);

      if (data?.user) {
        import("@/lib/login-history").then(({ recordLogin }) => recordLogin(data.user!.id));
      }
      // التفعيل اختياري تمامًا: لا يُطلب التحقق بالبصمة إلا إذا اختاره المستخدم
      // صراحةً من شاشة الدخول قبل الإرسال.
      if (!viaBiometric && bioOptIn && (await isBiometricSupported()) && !isBiometricEnabled()) {
        const ok = await enableBiometric(p, password);
        if (ok) toast.success("تم تفعيل الدخول بالبصمة على هذا الجهاز");
      }

      toast.success(check === "bound" ? "مرحباً بك — تم ربط حسابك بهذا الجهاز" : "مرحباً بك");
      nav({ to: data?.user ? await landingForUser(data.user.id) : "/shop", replace: true });
    } catch (unexpectedError) {
      const classified = classifyAppError(unexpectedError, { operation: "auth.signIn" });
      setError(classified.message);
      void logError({
        message: `Unexpected authentication failure: ${classified.kind}`,
        source: "auth.signIn",
        meta: {
          referenceId: classified.referenceId,
          kind: classified.kind,
          status: classified.status,
          code: classified.code,
        },
      });
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    void signIn(known ? known.phone : phone, password);
  };

  const loginWithBiometric = async () => {
    if (bioBusy || busy) return;
    setBioBusy(true);
    const creds = await biometricUnlock();
    setBioBusy(false);
    if (!creds) { setError("تعذّر التحقق من البصمة"); return; }
    await signIn(creds.phone, creds.password, true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-ivory-gradient" dir="rtl">
      <header className="bg-primary text-primary-foreground py-14 px-6 shadow-soft">
        <div className="max-w-md mx-auto text-center">
          <h1 className="text-2xl sm:text-3xl font-extrabold leading-snug">بوابة العامري لتجارة المواد الغذائية</h1>
          <p className="mt-2 text-sm text-primary-foreground/80">نظام الطلبات الذكي</p>
        </div>
      </header>

      <main className="flex-1 flex items-start justify-center px-4 -mt-8 pb-10">
        <div className="w-full max-w-md bg-card text-card-foreground rounded-2xl shadow-card p-6 border border-border">
          {compact ? (
            <>
              <h2 className="text-xl font-bold">مرحباً بعودتك</h2>
              <p className="text-sm text-muted-foreground mt-1">
                أدخل كلمة المرور للمتابعة <span dir="ltr" className="font-medium">({known!.masked})</span>
              </p>
            </>
          ) : (
            <>
              <h2 className="text-xl font-bold">تسجيل الدخول</h2>
              <p className="text-sm text-muted-foreground mt-1">أدخل رقم هاتفك وكلمة المرور</p>
            </>
          )}

          {expired && (
            <div className="mt-4 rounded-xl border border-accent/40 bg-accent/10 p-3 text-sm text-foreground">
              انتهت جلستك، يرجى تسجيل الدخول مجددًا
            </div>
          )}

          {blocked && (
            <div className="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              <div className="font-bold">تعذّر الدخول من هذا الجهاز</div>
              <p className="mt-1 leading-relaxed">
                هذا الحساب مرتبط بجهاز آخر معتمد مسبقًا، حفاظًا على أمان حسابك يرجى مراجعة الإدارة لاعتماد هذا الجهاز.
              </p>
              <p className="mt-1 text-xs opacity-90">
                يمكنك الاستمرار في استخدام جهازك المعتمد بشكل طبيعي. تم إرسال طلب اعتماد هذا الجهاز إلى الإدارة.
              </p>
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={submit} className="mt-5 space-y-4">
            {!compact && checkedDevice && (
              <div>
                <label htmlFor="login-phone" className="text-sm font-medium">رقم الهاتف</label>
                <input
                  id="login-phone" name="username" type="tel" inputMode="tel" dir="ltr"
                  autoComplete="username"
                  value={phone} onChange={(e) => setPhone(e.target.value)}
                  placeholder="أدخل رقم الهاتف"
                  className="mt-1 w-full h-11 rounded-lg border border-input bg-background text-foreground px-3 focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring transition text-right placeholder:text-right placeholder:text-muted-foreground"
                />
              </div>
            )}
            <div>
              <label htmlFor="login-password" className="text-sm font-medium">كلمة المرور</label>
              <div className="relative mt-1">
                <input
                  id="login-password" name="password"
                  type={showPass ? "text" : "password"}
                  autoComplete="current-password"
                  value={password} onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 rounded-lg border border-input bg-background text-foreground px-3 pl-10 focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring transition"
                />
                <button type="button" onClick={() => setShowPass((v) => !v)} aria-label={showPass ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} className="absolute inset-y-0 left-2 flex items-center text-muted-foreground hover:text-foreground transition">
                  {showPass ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>
            {bioSupported && bioReady && (
              <div className="space-y-2">
                <button
                  type="button" onClick={loginWithBiometric} disabled={bioBusy || busy}
                  className="w-full h-12 rounded-lg border-2 border-primary bg-primary/5 text-primary font-bold hover:bg-primary/10 disabled:opacity-60 transition inline-flex items-center justify-center gap-2"
                >
                  {bioBusy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Fingerprint className="w-6 h-6" />}
                  الدخول السريع بالبصمة
                </button>
                <button
                  type="button"
                  onClick={() => { disableBiometric(); setBioReady(false); toast.success("تم إيقاف الدخول بالبصمة على هذا الجهاز"); }}
                  className="w-full text-[11px] text-muted-foreground hover:text-foreground transition"
                >
                  إيقاف الدخول بالبصمة على هذا الجهاز
                </button>
              </div>
            )}
            {bioSupported && !bioReady && (
              <label className="flex items-start gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                <input
                  type="checkbox" checked={bioOptIn} onChange={(e) => setBioOptIn(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[hsl(var(--primary))]"
                />
                <span className="inline-flex items-center gap-1">
                  <Fingerprint className="w-4 h-4 text-primary" />
                  تفعيل الدخول بالبصمة على هذا الجهاز بعد هذا الدخول (اختياري)
                </span>
              </label>
            )}

            <button
              type="submit" disabled={busy}
              className="w-full h-11 rounded-lg bg-primary text-primary-foreground font-semibold hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background disabled:opacity-60 transition inline-flex items-center justify-center gap-2"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy ? "جارٍ تسجيل الدخول..." : "تسجيل الدخول"}
            </button>
          </form>

          <div className="mt-6 border-t border-border pt-4 text-center space-y-3">
            <Link to="/reset-password" className="block text-sm font-semibold text-primary hover:underline">
              هل نسيت كلمة المرور؟
            </Link>
            {compact ? (
              <button type="button" onClick={useAnotherNumber} className="text-xs text-muted-foreground hover:text-foreground transition">
                تسجيل الدخول برقم آخر
              </button>
            ) : (
              <Link to="/join/$tier" params={{ tier: "retail" }} className="inline-block w-full h-11 leading-[2.75rem] rounded-lg border border-primary text-primary font-semibold hover:bg-primary/10 transition">
                إنشاء حساب جديد
              </Link>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}