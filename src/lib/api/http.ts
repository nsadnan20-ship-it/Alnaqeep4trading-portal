/**
 * طبقة HTTP موحّدة لواجهات API العامة (server routes).
 * المرحلة الرابعة: توحيد الاستجابة والتحقق ومعالجة الأخطاء وCORS.
 *
 * التوافق الخلفي: `apiError`/`apiOk` يحافظان على نفس شكل الجسم المستخدم حاليًا
 * (`{ error: "code" }` و`{ ok: true, ... }`) حتى لا ينكسر أي متكامل قائم.
 */

export const CORS_HEADERS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, GET, OPTIONS",
  "access-control-allow-headers": "authorization, content-type, idempotency-key",
  "access-control-max-age": "86400",
};

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };

export function apiJson(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...JSON_HEADERS, ...CORS_HEADERS, ...extra },
  });
}

/** نجاح: يحافظ على `ok: true` مع أي حقول إضافية كما كانت. */
export function apiOk(payload: Record<string, unknown> = {}, status = 200): Response {
  return apiJson(status, { ok: true, ...payload });
}

/** خطأ: يحافظ على الحقل `error` كرمز نصي ثابت + حقول تفصيلية اختيارية. */
export function apiError(
  status: number,
  code: string,
  extra: Record<string, unknown> = {},
  headers: Record<string, string> = {},
): Response {
  return apiJson(status, { error: code, ...extra }, headers);
}

/** استجابة preflight موحّدة. */
export function apiPreflight(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

/** رفض طريقة غير مدعومة بشكل موحّد. */
export function apiMethodNotAllowed(): Response {
  return apiError(405, "method_not_allowed");
}

/** استخراج توكن Bearer من الترويسة. */
export function bearerToken(request: Request): string {
  const auth = request.headers.get("authorization") ?? "";
  return auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export type Validated<T> = { ok: true; value: T } | { ok: false; code: string; issues: ValidationIssue[] };

/** تغليف موحّد لأي مُحقِّق (Zod أو دالة يدوية) بحيث يعيد نفس الشكل. */
export function validate<T>(parse: () => T, code = "invalid_payload"): Validated<T> {
  try {
    return { ok: true, value: parse() };
  } catch (e: any) {
    const issues: ValidationIssue[] = Array.isArray(e?.issues)
      ? e.issues.map((i: any) => ({ path: (i.path ?? []).join("."), message: String(i.message ?? "invalid") }))
      : [{ path: "", message: String(e?.message ?? "invalid") }];
    return { ok: false, code, issues };
  }
}

/**
 * غلاف موحّد لمعالج API: يضمن CORS على كل استجابة (بما فيها الأخطاء)
 * ويحوّل أي استثناء غير متوقع إلى 500 بشكل موحّد بدون تسريب تفاصيل داخلية.
 */
export function withApi(
  handler: (ctx: { request: Request }) => Promise<Response>,
  onError?: (e: unknown) => void | Promise<void>,
) {
  return async (ctx: { request: Request }): Promise<Response> => {
    try {
      const res = await handler(ctx);
      const headers = new Headers(res.headers);
      for (const [k, v] of Object.entries(CORS_HEADERS)) if (!headers.has(k)) headers.set(k, v);
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    } catch (e) {
      try {
        await onError?.(e);
      } catch {
        /* التسجيل لا يجب أن يكسر الاستجابة */
      }
      return apiError(500, "internal_error");
    }
  };
}
