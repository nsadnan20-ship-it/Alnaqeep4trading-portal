// المصدر الوحيد لبيانات إصدار تطبيق Android (بوابة العامري الذكية).
// عند إصدار نسخة جديدة: يجب أن تتطابق الأرقام هنا مع Android ومسار الإصدار — الرابط الثابت لا يتغيّر أبدًا.
// اسم الحزمة ومفتاح التوقيع ثابتان في كل التحديثات.

export const APP_RELEASE = {
  packageId: "com.alamri.portal",
  versionName: "2.2.1",
  versionCode: 4,
  /** تاريخ آخر تحديث (ISO) */
  releasedAt: "2026-08-19",
  /** الحد الأدنى لنظام Android */
  minAndroid: "7.0 (API 24)",
  /** حجم تقريبي للعرض فقط */
  approxSizeMb: 12,
  /** الرابط الثابت الرسمي للتحميل (لا يتغيّر بين الإصدارات) */
  downloadPath: "/api/public/download/android",
  /** ملاحظات الإصدار المعروضة في صفحة التحميل */
  notes: [
    "توقيع إنتاج ثابت (v1–v4) ومتوافق مع Google Play Protect.",
    "استهداف Android 16 (API 36) مع أحدث إجراءات الخصوصية.",
    "لا تتأثر البيانات أو الطلبات عند التحديث فوق النسخة السابقة.",
  ],
} as const;

/**
 * وجهة ملف APK الفعلية.
 * الأولوية:
 *  1) ANDROID_APK_URL — رابط مباشر لملف APK (يتجاوز كل شيء).
 *  2) ANDROID_RELEASE_REPO — مستودع GitHub بصيغة "owner/repo"؛ يُبنى منه رابط
 *     أحدث إصدار موقّع تلقائيًا.
 * إن لم يُضبط أي منهما، تُعاد null ويردّ الرابط الثابت برسالة واضحة بدل 404.
 */
/** المستودع الرسمي الافتراضي لإصدارات APK */
const DEFAULT_RELEASE_REPO = "aalameri4trading-wq/alameri-for-trading";

export function resolveApkUrl(): string | null {
  const direct = process.env["ANDROID_APK_URL"];
  const repo = process.env["ANDROID_RELEASE_REPO"] || DEFAULT_RELEASE_REPO;
  const url =
    direct ??
    `https://github.com/${repo}/releases/latest/download/alamri-portal-release.apk`;
  if (!url) return null;
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}version=${APP_RELEASE.versionCode}`;
}
