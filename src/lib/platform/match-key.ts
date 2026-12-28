/**
 * تطبيع مفاتيح المطابقة (Matching Keys) — مصدر وحيد للحقيقة
 * ---------------------------------------------------------
 * يُستخدم في كل مكان تُقارن فيه قيمة مفتاح (رقم الصنف، الكود، الفئة...)
 * بين ملف مستورد وسجل قائم في قاعدة البيانات:
 *   • تحويل الأرقام العربية إلى لاتينية
 *   • حذف المسافات الخفية وفواصل الاتجاه والتطويل
 *   • تقليص المسافات المتكررة وإزالة الأطراف
 *   • توحيد حالة الأحرف
 * وللمطابقة المتساهلة (loose) تُحذف الأصفار البادئة والفواصل الشكلية.
 */

const AR_DIGITS: Record<string, string> = {
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
  "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
};

/** المفتاح المعياري: يُخزَّن ويُقارن به مباشرة. */
export function normalizeMatchKey(value: unknown): string {
  if (value == null) return "";
  let s = typeof value === "number" ? String(value) : String(value);
  try {
    s = s.normalize("NFKC");
  } catch {
    /* ignore */
  }
  return s
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u0640]/g, "")
    .replace(/[٠-٩۰-۹]/g, (d) => AR_DIGITS[d] ?? d)
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

/** مفتاح متساهل: يتجاهل الأصفار البادئة والفواصل الشكلية (- _ / . مسافة). */
export function looseMatchKey(value: unknown): string {
  const base = normalizeMatchKey(value).replace(/[\s._\-/\\]+/g, "");
  return /^\d+$/.test(base) ? base.replace(/^0+(?=\d)/, "") : base;
}

/** مفتاح مركّب من عدة أعمدة. */
export function compositeKey(
  row: Record<string, unknown>,
  cols: readonly string[],
  loose = false,
): string {
  const fn = loose ? looseMatchKey : normalizeMatchKey;
  return cols.map((c) => fn(row[c])).join("\u0001");
}

/**
 * تنظيف قيمة مفتاح قبل الكتابة في قاعدة البيانات:
 * نفس التطبيع دون تغيير حالة الأحرف (حتى لا تُحرَّف الأكواد الأبجدية).
 */
export function cleanKeyValue(value: unknown): string {
  if (value == null) return "";
  let s = String(value);
  try {
    s = s.normalize("NFKC");
  } catch {
    /* ignore */
  }
  return s
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u0640]/g, "")
    .replace(/[٠-٩۰-۹]/g, (d) => AR_DIGITS[d] ?? d)
    .replace(/\s+/g, " ")
    .trim();
}
