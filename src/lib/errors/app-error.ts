/**
 * نموذج الخطأ الموحّد ورسائل المستخدم الآمنة.
 *
 * قاعدة تشغيلية ملزمة:
 * - لا تظهر «بيانات الدخول غير صحيحة» إلا بإشارة صريحة من مزود المصادقة.
 * - لا تُعرض التفاصيل التقنية أو الأسرار للمستخدم.
 * - كل خطأ غير معروف يحمل مرجع دعم قابلًا للبحث في السجل.
 */
import { scrubSecrets } from "@/lib/secret-scrub";

export type Severity = "info" | "warning" | "error" | "critical";
export type AppErrorKind =
  | "invalid_credentials"
  | "offline"
  | "service_unavailable"
  | "maintenance"
  | "session_expired"
  | "forbidden"
  | "validation"
  | "rate_limited"
  | "timeout"
  | "not_found"
  | "conflict"
  | "unknown";

export const SEVERITY_LABEL: Record<Severity, string> = {
  info: "معلومة",
  warning: "تحذير",
  error: "خطأ",
  critical: "حرج",
};

export const SEVERITY_ORDER: Severity[] = ["info", "warning", "error", "critical"];

export interface AppErrorShape {
  code: string;
  message: string;
  module?: string;
  context?: Record<string, unknown>;
  user_id?: string | null;
  request_id: string;
  related?: { kind: "order" | "sync" | "import" | "export" | "other"; id: string } | undefined;
  severity: Severity;
  timestamp: string;
  /** للمشرفين فقط، ولا تظهر في الواجهة. */
  technical?: string | undefined;
}

export interface AppErrorContext {
  online?: boolean;
  validationMessage?: string;
  referenceId?: string;
  operation?: string;
}

export interface ClassifiedAppError {
  kind: AppErrorKind;
  message: string;
  referenceId: string;
  retryable: boolean;
  status?: number;
  code?: string;
}

const MESSAGES: Record<Exclude<AppErrorKind, "validation" | "unknown">, string> = {
  invalid_credentials: "بيانات الدخول غير صحيحة",
  offline: "لا يوجد اتصال بالإنترنت — تم حفظ عملك وسيُستأنف تلقائيًا",
  service_unavailable: "الخدمة متوقفة مؤقتًا — نحاول إعادة الاتصال",
  maintenance: "النظام تحت الصيانة مؤقتًا",
  session_expired: "انتهت الجلسة، يرجى تسجيل الدخول مجددًا",
  forbidden: "ليس لديك صلاحية لتنفيذ هذا الإجراء",
  rate_limited: "محاولات كثيرة خلال وقت قصير — انتظر قليلًا ثم أعد المحاولة",
  timeout: "استغرقت الخدمة وقتًا أطول من المتوقع — أعد المحاولة",
  not_found: "العنصر المطلوب غير موجود",
  conflict: "تعارض في البيانات — حدّث الصفحة وأعد المحاولة",
};

function recordOf(error: unknown): Record<string, unknown> {
  return error && typeof error === "object" ? error as Record<string, unknown> : {};
}

function textValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function numericValue(value: unknown): number | undefined {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function newRequestId(): string {
  const g = globalThis as { crypto?: { randomUUID?: () => string } };
  if (g.crypto?.randomUUID) return g.crypto.randomUUID();
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function newSupportReferenceId(): string {
  const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  const g = globalThis as { crypto?: { getRandomValues?: (a: Uint32Array) => Uint32Array } };
  const randomValues = g.crypto?.getRandomValues?.(new Uint32Array(1));
  const random = randomValues
    ? (randomValues[0] ?? 0).toString(36).slice(-5)
    : Math.random().toString(36).slice(2, 7);
  return `AMR-${stamp}-${random.toUpperCase()}`;
}

export function classifyAppError(
  error: unknown,
  context: AppErrorContext = {},
): ClassifiedAppError {
  const record = recordOf(error);
  const status = numericValue(record.status ?? record.statusCode);
  const code = textValue(record.code ?? record.error_code).toLowerCase();
  const rawMessage = [
    textValue(record.message),
    textValue(record.error_description),
    textValue(record.details),
    typeof error === "string" ? error : "",
  ].filter(Boolean).join(" ").toLowerCase();
  const referenceId = context.referenceId || newSupportReferenceId();
  const online =
    context.online ??
    (typeof navigator === "undefined" ? true : navigator.onLine !== false);

  const result = (
    kind: AppErrorKind,
    message: string,
    retryable: boolean,
  ): ClassifiedAppError => ({
    kind,
    message,
    referenceId,
    retryable,
    status,
    code: code || undefined,
  });

  if (!online) return result("offline", MESSAGES.offline, true);

  if (
    code === "maintenance" ||
    rawMessage.includes("maintenance mode") ||
    rawMessage.includes("under maintenance") ||
    rawMessage.includes("تحت الصيانة")
  ) {
    return result("maintenance", MESSAGES.maintenance, true);
  }

  // لا يكفي status=400 وحده للحكم على كلمة المرور.
  if (
    code === "invalid_credentials" ||
    code === "invalid_grant" ||
    (status === 400 && rawMessage.includes("invalid login credentials"))
  ) {
    return result("invalid_credentials", MESSAGES.invalid_credentials, false);
  }

  if (
    rawMessage.includes("no api key") ||
    rawMessage.includes("missing api key") ||
    rawMessage.includes("invalid api key")
  ) {
    return result("service_unavailable", MESSAGES.service_unavailable, true);
  }

  if (
    status === 408 ||
    code === "timeout" ||
    code === "aborterror" ||
    rawMessage.includes("timed out") ||
    rawMessage.includes("timeout")
  ) {
    return result("timeout", MESSAGES.timeout, true);
  }

  if (
    status === 429 ||
    code === "rate_limited" ||
    code === "over_request_rate_limit" ||
    code === "over_email_send_rate_limit" ||
    rawMessage.includes("rate limit")
  ) {
    return result("rate_limited", MESSAGES.rate_limited, true);
  }

  if (
    (status !== undefined && status >= 500) ||
    code === "network_error" ||
    code === "fetch_error" ||
    rawMessage.includes("failed to fetch") ||
    rawMessage.includes("fetch failed") ||
    rawMessage.includes("network request failed") ||
    rawMessage.includes("networkerror") ||
    rawMessage.includes("load failed") ||
    rawMessage.includes("connection refused")
  ) {
    return result("service_unavailable", MESSAGES.service_unavailable, true);
  }

  if (
    status === 401 ||
    code === "not_authenticated" ||
    code === "bad_jwt" ||
    code === "jwt_expired" ||
    code === "session_not_found" ||
    code === "refresh_token_not_found" ||
    rawMessage.includes("jwt expired") ||
    rawMessage.includes("invalid refresh token")
  ) {
    return result("session_expired", MESSAGES.session_expired, false);
  }

  if (
    status === 403 ||
    code === "permission_denied" ||
    code === "42501" ||
    code === "pgrst301" ||
    code === "insufficient_privilege" ||
    rawMessage.includes("row-level security") ||
    rawMessage.includes("permission denied") ||
    rawMessage === "forbidden"
  ) {
    return result("forbidden", MESSAGES.forbidden, false);
  }

  if (status === 404 || code === "not_found" || code === "pgrst116") {
    return result("not_found", MESSAGES.not_found, false);
  }

  if (status === 409 || code === "conflict" || code === "23505") {
    return result("conflict", MESSAGES.conflict, false);
  }

  if (
    status === 422 ||
    code === "validation_error" ||
    code === "invalid_input" ||
    code === "data_error" ||
    rawMessage.includes("validation")
  ) {
    return result(
      "validation",
      context.validationMessage || "البيانات المدخلة غير صالحة — راجع الحقول المطلوبة",
      false,
    );
  }

  // رسائل التطبيق المعلّمة صراحةً بأنها آمنة للعرض.
  const safe = record.userMessage;
  if (typeof safe === "string" && safe.trim()) {
    return result("unknown", safe.trim(), false);
  }
  if (typeof safe === "function") {
    try {
      const value = String((safe as () => unknown)());
      if (value.trim()) return result("unknown", value.trim(), false);
    } catch {
      // نعود إلى الرسالة الآمنة العامة.
    }
  }

  return result(
    "unknown",
    `تعذّر إكمال العملية — مرجع الدعم: ${referenceId}`,
    false,
  );
}

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  const classified = classifyAppError(error);
  if (!classified.retryable || classified.kind === "offline") return false;
  if (classified.kind === "rate_limited") return failureCount < 1;
  return failureCount < 2;
}

/** الرسالة الآمنة الوحيدة المسموح بعرضها للمستخدم. */
export function userMessage(error: unknown, context: AppErrorContext = {}): string {
  return classifyAppError(error, context).message;
}

function codeFrom(error: unknown): string {
  const record = recordOf(error);
  const code = textValue(record.code ?? record.error_code);
  if (code) return code;
  const classified = classifyAppError(error);
  return classified.kind;
}

export interface NormalizeOptions {
  module?: string;
  severity?: Severity;
  userId?: string | null;
  requestId?: string;
  context?: Record<string, unknown>;
  related?: AppErrorShape["related"];
}

export function normalizeError(error: unknown, opts: NormalizeOptions = {}): AppErrorShape {
  const classified = classifyAppError(error, {
    operation: opts.module,
    referenceId: opts.requestId,
  });
  const raw =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === "string"
        ? error
        : (() => {
            try {
              return JSON.stringify(error);
            } catch {
              return String(error);
            }
          })();

  return {
    code: codeFrom(error),
    message: classified.message,
    ...(opts.module ? { module: opts.module } : {}),
    context: scrubContext({
      ...opts.context,
      supportReferenceId: classified.referenceId,
      errorKind: classified.kind,
    }),
    user_id: opts.userId ?? null,
    request_id: opts.requestId ?? classified.referenceId,
    related: opts.related,
    severity:
      opts.severity ??
      (classified.kind === "forbidden" || classified.kind === "validation" ? "warning" : "error"),
    timestamp: new Date().toISOString(),
    technical: scrubSecrets(raw).slice(0, 2000),
  };
}

export function scrubContext(ctx?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!ctx) return undefined;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(ctx)) {
    if (/token|secret|key|password|authorization|apikey|bearer/i.test(key)) {
      out[key] = "[redacted]";
      continue;
    }
    out[key] = typeof value === "string" ? scrubSecrets(value) : value;
  }
  return out;
}
