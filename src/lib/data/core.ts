/**
 * طبقة الوصول للبيانات (Data Access Layer) — النواة
 * المرحلة الرابعة: توحيد قاعدة البيانات وواجهات API والتكاملات.
 *
 * كل المستودعات (repositories) تمر من هنا للحصول على:
 *  - معالجة أخطاء موحّدة (DataError برمز ثابت ورسالة عربية للمستخدم)
 *  - ترقيم صفحات موحّد (Pagination) للبيانات الكبيرة
 *  - نقطة واحدة لتبديل العميل أو إضافة قياس أداء لاحقًا
 *
 * ملاحظة أمان: هذه الطبقة تعمل بعميل المتصفح (RLS يُطبَّق كالمستخدم).
 * الفرض الفعلي للصلاحيات يبقى في RLS و`require_permission()` على الخادم.
 */
import { supabase } from "@/integrations/supabase/client";

export type Db = typeof supabase;

/** العميل الافتراضي للطبقة — يسمح بالحقن في الاختبارات. */
export function db(): Db {
  return supabase;
}

/** خطأ موحّد لكل عمليات البيانات. */
export class DataError extends Error {
  readonly code: string;
  readonly operation: string;
  readonly details?: string | undefined;
  readonly hint?: string | undefined;

  constructor(
    operation: string,
    message: string,
    opts: { code?: string; details?: string | null; hint?: string | null } = {},
  ) {
    super(message);
    this.name = "DataError";
    this.operation = operation;
    this.code = opts.code || "data_error";
    this.details = opts.details ?? undefined;
    this.hint = opts.hint ?? undefined;
  }

  /** رسالة عربية مناسبة للعرض للمستخدم النهائي. */
  get userMessage(): string {
    switch (this.code) {
      case "42501":
        return "لا تملك صلاحية تنفيذ هذه العملية.";
      case "23505":
        return "القيمة مكررة — يوجد سجل بنفس البيانات.";
      case "23503":
        return "لا يمكن إتمام العملية لوجود سجلات مرتبطة.";
      case "23502":
        return "حقل مطلوب غير معبأ.";
      case "PGRST116":
        return "السجل غير موجود.";
      default:
        return this.message || "تعذّر تنفيذ العملية، حاول مجددًا.";
    }
  }
}

interface PgResult<T> {
  data: T | null;
  error: { message: string; code?: string; details?: string | null; hint?: string | null } | null;
}

/** يفك نتيجة Supabase ويحوّل الخطأ إلى DataError. */
export function unwrap<T>(res: PgResult<T>, operation: string): T {
  if (res.error) {
    throw new DataError(operation, res.error.message, {
      code: res.error.code ?? "data_error",
      details: res.error.details ?? null,
      hint: res.error.hint ?? null,
    });
  }
  return res.data as T;
}

/** مثل unwrap لكنه يسمح بغياب السجل (maybeSingle). */
export function unwrapMaybe<T>(res: PgResult<T>, operation: string): T | null {
  if (res.error) return unwrap(res, operation);
  return res.data ?? null;
}

/** مثل unwrap لكنه يعيد مصفوفة فارغة بدل null (للقوائم). */
export function unwrapList<T>(res: PgResult<T[]>, operation: string): T[] {
  return unwrap(res, operation) ?? [];
}

/* ------------------------------- Pagination ------------------------------ */

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 500;

export interface PageRequest {
  page?: number;
  pageSize?: number;
}

export interface PageResult<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  hasMore: boolean;
}

export function normalizePage(req: PageRequest = {}): { page: number; pageSize: number; from: number; to: number } {
  const page = Math.max(1, Math.floor(req.page ?? 1));
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(req.pageSize ?? DEFAULT_PAGE_SIZE)));
  const from = (page - 1) * pageSize;
  return { page, pageSize, from, to: from + pageSize - 1 };
}

export function toPageResult<T>(
  rows: T[] | null,
  count: number | null,
  page: number,
  pageSize: number,
): PageResult<T> {
  const total = count ?? rows?.length ?? 0;
  const list = rows ?? [];
  return {
    rows: list,
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    hasMore: page * pageSize < total,
  };
}

/**
 * ينفّذ استعلامًا مرقّمًا: يمرر (from,to) للبنّاء ويعيد نتيجة موحّدة مع العدد الكلي.
 * الاستخدام:
 *   await paginate("products.list", { page, pageSize }, (from,to) =>
 *     db().from("products").select("*", { count: "exact" }).range(from, to))
 */
export async function paginate<T>(
  operation: string,
  req: PageRequest,
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; count: number | null; error: any }>,
): Promise<PageResult<T>> {
  const { page, pageSize, from, to } = normalizePage(req);
  const res = await build(from, to);
  if (res.error) {
    throw new DataError(operation, res.error.message, {
      code: res.error.code ?? "data_error",
      details: res.error.details ?? null,
      hint: res.error.hint ?? null,
    });
  }
  return toPageResult<T>(res.data, res.count, page, pageSize);
}

/** يحوّل أي خطأ إلى رسالة عربية صالحة للعرض (للاستخدام مع toast). */
export function describeError(e: unknown): string {
  if (e instanceof DataError) return e.userMessage;
  if (e instanceof Error) return e.message;
  return "خطأ غير متوقع";
}
