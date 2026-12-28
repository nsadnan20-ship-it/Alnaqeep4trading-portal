// Client-side error logger — writes to public.error_logs
import { supabase } from "@/integrations/supabase/client";

type LogLevel = "error" | "warning" | "info";

interface LogPayload {
  level?: LogLevel;
  source?: string;
  message: string;
  stack?: string;
  url?: string;
  meta?: Record<string, unknown>;
}

let lastKey = "";
let lastAt = 0;

export async function logError(payload: LogPayload) {
  try {
    // dedupe identical bursts within 3s
    const key = `${payload.level ?? "error"}|${payload.message}|${payload.url ?? ""}`;
    const now = Date.now();
    if (key === lastKey && now - lastAt < 3000) return;
    lastKey = key; lastAt = now;

    // قناة موحدة: العميل لم يعد يكتب في error_logs مباشرة.
    // الدالة الخادمية تشتق المستخدم وتطبق حدًا للمعدل وتنقّي الأسرار.
    await supabase.rpc("log_client_error" as any, {
      _message: payload.message.slice(0, 2000),
      _level: payload.level ?? "error",
      _source: payload.source ?? "client",
      _stack: payload.stack?.slice(0, 8000) ?? null,
      _url: payload.url ?? (typeof window !== "undefined" ? window.location.href : null),
      _user_agent: typeof navigator !== "undefined" ? navigator.userAgent : null,
      _meta: (payload.meta ?? null) as any,
    });
  } catch {
    // swallow — never let the logger crash the app
  }
}

let installed = false;
export function installGlobalErrorLogger() {
  if (installed || typeof window === "undefined") return;
  installed = true;

  window.addEventListener("error", (e) => {
    const err = (e as ErrorEvent).error;
    void logError({
      message: err?.message || (e as ErrorEvent).message || "Unknown error",
      stack: err?.stack,
      source: "window.onerror",
    });
  });

  window.addEventListener("unhandledrejection", (e) => {
    const r = (e as PromiseRejectionEvent).reason;
    const msg = typeof r === "string" ? r : r?.message ?? "Unhandled promise rejection";
    void logError({
      message: msg,
      stack: r?.stack,
      source: "unhandledrejection",
    });
  });
}
