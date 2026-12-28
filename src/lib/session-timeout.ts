/**
 * إدارة مدة الجلسة — جلسة مطلقة مدتها 12 ساعة.
 *
 * - عند تسجيل الدخول بنجاح يُسجَّل وقت بدء الجلسة.
 * - يستطيع المستخدم إغلاق التطبيق وفتحه خلال المدة دون إدخال كلمة المرور.
 * - بعد انتهاء المدة تُلغى الجلسة ورموزها ويعود المستخدم لشاشة الدخول.
 *
 * لا تُحفظ كلمة المرور هنا ولا في أي مكان داخل التطبيق.
 */
const KEY_START = "alamri_session_started_at";
export const KEY_EXPIRED_FLAG = "alamri_session_expired";
export const SESSION_MAX_HOURS = 12;

const maxMs = () => SESSION_MAX_HOURS * 3600_000;

export function startSession() {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY_START, String(Date.now()));
  localStorage.removeItem(KEY_EXPIRED_FLAG);
}

export function clearSessionMarker() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(KEY_START);
}

/** يُستدعى مرة واحدة عند وجود جلسة بدون علامة بداية (توافق مع الجلسات القديمة). */
export function ensureSessionStarted() {
  if (typeof window === "undefined") return;
  if (!localStorage.getItem(KEY_START)) startSession();
}

export function isSessionExpired(): boolean {
  if (typeof window === "undefined") return false;
  const start = Number(localStorage.getItem(KEY_START));
  if (!start) return false;
  return Date.now() - start > maxMs();
}

export function remainingMs(): number {
  if (typeof window === "undefined") return maxMs();
  const start = Number(localStorage.getItem(KEY_START));
  if (!start) return maxMs();
  return Math.max(0, start + maxMs() - Date.now());
}

/** علامة تُقرأ في شاشة الدخول لعرض رسالة انتهاء الجلسة. */
export function markExpiredNotice() {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY_EXPIRED_FLAG, "1");
  clearSessionMarker();
}

export function consumeExpiredNotice(): boolean {
  if (typeof window === "undefined") return false;
  const v = localStorage.getItem(KEY_EXPIRED_FLAG);
  if (v) localStorage.removeItem(KEY_EXPIRED_FLAG);
  return !!v;
}

/**
 * يراقب انتهاء مدة الجلسة (12 ساعة من لحظة الدخول) ويستدعي onExpire.
 * يُرجع دالة لإلغاء المراقبة.
 */
export function installSessionTimeout(onExpire: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  let done = false;
  const check = () => {
    if (done) return;
    if (isSessionExpired()) {
      done = true;
      markExpiredNotice();
      onExpire();
    }
  };

  check();
  const onVisible = () => { if (document.visibilityState === "visible") check(); };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", check);
  const timer = window.setInterval(check, 60_000);

  return () => {
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", check);
    window.clearInterval(timer);
  };
}
