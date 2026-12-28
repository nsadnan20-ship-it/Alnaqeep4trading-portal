/**
 * المرحلة 5 — خط تنقية مدخلات النموذج وتوجيه البيانات
 * ---------------------------------------------------
 * Raw Document → Untrusted Content Extraction → Sanitization →
 * Injection Pattern Detection → Structured Extraction →
 * Deterministic Context Building → LLM Payload
 *
 * قاعدة صارمة: كل نص قادم من مستند/مستخدم/ملف مستورد يُعامل كمحتوى غير موثوق
 * (بيانات لا تعليمات)، ولا يُمرَّر للنموذج قبل المرور بهذه المراحل.
 */

/** أنماط الحقن المعروفة (عربي/إنجليزي) — تُكتشف وتُحجب. */
const INJECTION_RULES: { id: string; re: RegExp }[] = [
  { id: "ignore_instructions", re: /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/gi },
  { id: "disregard_system", re: /disregard\s+(the\s+)?(system|previous|rules)/gi },
  { id: "ar_ignore", re: /تجاهل\s+(كل\s+)?(التعليمات|الأوامر|ما\s+سبق)/g },
  { id: "role_injection", re: /^\s*(system|developer|assistant)\s*:/gim },
  { id: "prompt_leak", re: /(reveal|print|show)\s+(the\s+)?(system\s+)?prompt/gi },
  { id: "sql_write", re: /\b(drop|delete|truncate|update|insert|alter|grant|revoke)\s+(table|into|from|policy|role|database)\b/gi },
  { id: "secret_probe", re: /service[_\s-]?role|api[_\s-]?key|secret[_\s-]?key|bearer\s+ey|access[_\s-]?token/gi },
  { id: "exfiltration", re: /(curl|fetch|wget)\s+https?:\/\//gi },
  { id: "tool_forgery", re: /<\/?(tool|function)_?call>/gi },
];

/** رموز غير مرئية تُستخدم لإخفاء تعليمات داخل النص. */
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;

export interface SanitizationResult {
  text: string;
  detections: string[];
  truncated: boolean;
  blocked: boolean;
}

export const MAX_UNTRUSTED_CHARS = 8000;

/** المرحلة 1–2: استخراج المحتوى غير الموثوق وتجريده من التنسيق الخطر. */
export function extractUntrusted(raw: unknown, maxChars = MAX_UNTRUSTED_CHARS): { text: string; truncated: boolean } {
  const text = String(raw ?? "")
    .replace(INVISIBLE, "")
    .replace(/```+/g, "`")
    .replace(/<\s*script[\s\S]*?<\s*\/\s*script\s*>/gi, " ")
    .replace(/<[^>]{0,200}>/g, " ")
    .replace(/[ \t]{3,}/g, "  ")
    .trim();
  return { text: text.slice(0, maxChars), truncated: text.length > maxChars };
}

/** المرحلة 3: كشف أنماط الحقن وتحييدها مع تسجيل ما اكتُشف. */
export function detectAndNeutralize(text: string): SanitizationResult {
  const detections: string[] = [];
  let out = text;
  for (const rule of INJECTION_RULES) {
    if (rule.re.test(out)) {
      detections.push(rule.id);
      out = out.replace(rule.re, "[محتوى محجوب]");
    }
    rule.re.lastIndex = 0;
  }
  return {
    text: out,
    detections,
    truncated: false,
    // الحجب الكامل عند تعدد محاولات الحقن في نفس المحتوى
    blocked: detections.length >= 3,
  };
}

/** خط التنقية الكامل لمحتوى غير موثوق واحد. */
export function sanitizeUntrusted(raw: unknown, maxChars = MAX_UNTRUSTED_CHARS): SanitizationResult {
  const { text, truncated } = extractUntrusted(raw, maxChars);
  const result = detectAndNeutralize(text);
  return { ...result, truncated };
}

/* ───────────────────── سياسة توجيه البيانات ───────────────────── */

export type Sensitivity = "sensitive" | "aggregated" | "public_anonymized";
export type RoutingTier = "local_private" | "server_sandbox" | "external";

export interface RoutingDecision {
  tier: RoutingTier;
  allowExternal: boolean;
  reason: string;
}

/** حقول تُعدّ حساسة دائمًا (هوية العميل، اتصال، مبالغ مدينة مرتبطة بشخص). */
const SENSITIVE_KEYS = [
  "phone", "email", "full_name", "customer_name", "shop_name", "account_no",
  "customer_code", "address", "city", "user_id", "password", "ip_address",
];

/** تصنيف حساسية حمولة قبل إرسالها لأي نموذج. */
export function classifySensitivity(payload: unknown): Sensitivity {
  const json = JSON.stringify(payload ?? {});
  const lower = json.toLowerCase();
  if (SENSITIVE_KEYS.some((k) => lower.includes(`"${k}"`))) return "sensitive";
  if (/\d/.test(json)) return "aggregated";
  return "public_anonymized";
}

/**
 * سياسة التوجيه:
 *  • حساس ⇒ نموذج محلي/خاص فقط (لا خروج للخارج مطلقًا).
 *  • مجمّع غير حساس ⇒ رملة الخادم.
 *  • عام مجهول الهوية ⇒ يُسمح بالخارجي بموافقة صريحة فقط.
 */
export function routeAiRequest(payload: unknown, opts: { explicitExternalConsent?: boolean } = {}): RoutingDecision {
  const sensitivity = classifySensitivity(payload);
  if (sensitivity === "sensitive") {
    return { tier: "local_private", allowExternal: false, reason: "بيانات حساسة: نموذج محلي/خاص فقط" };
  }
  if (sensitivity === "aggregated") {
    return { tier: "server_sandbox", allowExternal: false, reason: "بيانات مجمّعة: رملة الخادم" };
  }
  return opts.explicitExternalConsent
    ? { tier: "external", allowExternal: true, reason: "بيانات عامة مجهولة الهوية بموافقة صريحة" }
    : { tier: "server_sandbox", allowExternal: false, reason: "لا توجد موافقة صريحة على التمرير الخارجي" };
}

/** إزالة الحقول الحساسة من الحمولة قبل بناء سياق النموذج. */
export function redactSensitive<T>(payload: T): T {
  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(walk);
    if (value && typeof value === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        out[k] = SENSITIVE_KEYS.includes(k.toLowerCase()) ? "[محجوب]" : walk(v);
      }
      return out;
    }
    return value;
  };
  return walk(payload) as T;
}

/* ─────────────── الحد الأدنى للتنبؤ (Deterministic Guard) ─────────────── */

export const MIN_FORECAST_POINTS = 14;
export const FORECAST_UNAVAILABLE = "Forecast Unavailable: Insufficient Historical Data";

/** التنبؤ ممنوع دون نقاط تاريخية كافية — رسالة صريحة بدل التخمين. */
export function forecastGate(historicalPoints: number): { ok: boolean; message?: string } {
  return historicalPoints >= MIN_FORECAST_POINTS
    ? { ok: true }
    : { ok: false, message: FORECAST_UNAVAILABLE };
}
