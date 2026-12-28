/**
 * أدوات التنسيق المركزية — المرحلة السادسة (بند 5)
 * ------------------------------------------------
 * المصدر الوحيد لتنسيق العملة والأرقام والنسب والتواريخ والمدد داخل التطبيق.
 *
 * قواعد ملزمة:
 *  - Locale عربي موحّد بأرقام لاتينية (`ar-YE-u-nu-latn`) لضمان قابلية القراءة
 *    والتصدير إلى Excel دون تلف.
 *  - لا يُثبَّت رمز عملة داخل الكود: العملة تُقرأ من الإعدادات
 *    (`admin_settings.currency_code/_symbol/_decimals`) عبر `setCurrencyConfig`.
 *  - لا يُسمح باستخدام `Intl.NumberFormat` / `Intl.DateTimeFormat` مباشرة
 *    داخل الصفحات؛ تُستخدم هذه الوحدة بدلًا عنها.
 */

/** الـ Locale الموحد للتطبيق (عربي + أرقام لاتينية). */
export const APP_LOCALE = "ar-YE-u-nu-latn";

export interface CurrencyConfig {
  code: string;
  symbol: string;
  decimals: number;
}

/** القيمة الافتراضية قبل تحميل الإعدادات — تُستبدل فور وصول `admin_settings`. */
const DEFAULT_CURRENCY: CurrencyConfig = { code: "YER", symbol: "ريال", decimals: 0 };

let currencyConfig: CurrencyConfig = { ...DEFAULT_CURRENCY };

/** حقن إعدادات العملة القادمة من قاعدة البيانات (تُستدعى من `useSettings`). */
export function setCurrencyConfig(partial: Partial<CurrencyConfig> | null | undefined): void {
  if (!partial) return;
  currencyConfig = {
    code: partial.code ?? currencyConfig.code,
    symbol: partial.symbol ?? currencyConfig.symbol,
    decimals:
      typeof partial.decimals === "number" && partial.decimals >= 0 && partial.decimals <= 4
        ? partial.decimals
        : currencyConfig.decimals,
  };
}

/** قراءة إعدادات العملة الحالية. */
export function getCurrencyConfig(): CurrencyConfig {
  return { ...currencyConfig };
}

/** إعادة الضبط للقيم الافتراضية (تُستخدم في الاختبارات فقط). */
export function resetCurrencyConfig(): void {
  currencyConfig = { ...DEFAULT_CURRENCY };
}

function toNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export interface NumberOptions {
  min?: number;
  max?: number;
  /** النص المعروض عند غياب القيمة (افتراضي: —) */
  fallback?: string;
}

/** تنسيق رقم عام. */
export function formatNumber(value: unknown, opts: NumberOptions = {}): string {
  const n = toNumber(value);
  if (n === null) return opts.fallback ?? "—";
  return new Intl.NumberFormat(APP_LOCALE, {
    minimumFractionDigits: opts.min ?? 0,
    maximumFractionDigits: opts.max ?? 2,
  }).format(n);
}

/** تنسيق عدد صحيح (كميات، أعداد سجلات). */
export function formatInt(value: unknown, fallback = "—"): string {
  return formatNumber(value, { min: 0, max: 0, fallback });
}

/** تنسيق مبلغ مالي بدون رمز العملة (للجداول والتصدير). */
export function formatAmount(value: unknown, fallback = "—"): string {
  // عدد الخانات العشرية يأتي من إعدادات النظام (0 للريال اليمني مثلًا)،
  // ويُطبَّق كحدّ أدنى وأقصى معًا حتى لا تظهر كسور غير مرغوبة.
  const d = currencyConfig.decimals;
  return formatNumber(value, { min: d, max: d, fallback });
}

/** تنسيق مبلغ مالي مع رمز العملة المعتمد من الإعدادات. */
export function formatCurrency(value: unknown, fallback = "—"): string {
  const n = toNumber(value);
  if (n === null) return fallback;
  return `${formatAmount(n)} ${currencyConfig.symbol}`.trim();
}

/** اختصار المبالغ الكبيرة (١٢٫٣ ألف / ٤٫١ مليون) للمؤشرات التنفيذية. */
export function formatCompact(value: unknown, fallback = "—"): string {
  const n = toNumber(value);
  if (n === null) return fallback;
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `${formatNumber(n / 1_000_000_000, { max: 1 })} مليار`;
  if (abs >= 1_000_000) return `${formatNumber(n / 1_000_000, { max: 1 })} مليون`;
  if (abs >= 1_000) return `${formatNumber(n / 1_000, { max: 1 })} ألف`;
  return formatNumber(n, { max: 1 });
}

/**
 * تنسيق نسبة مئوية.
 * @param value القيمة (0.15 عند `asRatio` أو 15 عند القيمة المباشرة)
 */
export function formatPercent(
  value: unknown,
  opts: { asRatio?: boolean; max?: number; fallback?: string } = {},
): string {
  const n = toNumber(value);
  if (n === null) return opts.fallback ?? "—";
  const pct = opts.asRatio ? n * 100 : n;
  return `${formatNumber(pct, { max: opts.max ?? 1 })}%`;
}

function toDate(value: unknown): Date | null {
  if (value == null || value === "") return null;
  const d = value instanceof Date ? value : new Date(value as string);
  return Number.isFinite(d.getTime()) ? d : null;
}

/** تاريخ فقط: 2026-08-02 → ٠٢/٠٨/٢٠٢٦ بالأرقام اللاتينية. */
export function formatDate(value: unknown, fallback = "—"): string {
  const d = toDate(value);
  if (!d) return fallback;
  return new Intl.DateTimeFormat(APP_LOCALE, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** تاريخ ووقت. */
export function formatDateTime(value: unknown, fallback = "—"): string {
  const d = toDate(value);
  if (!d) return fallback;
  return new Intl.DateTimeFormat(APP_LOCALE, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/** وقت فقط. */
export function formatTime(value: unknown, fallback = "—"): string {
  const d = toDate(value);
  if (!d) return fallback;
  return new Intl.DateTimeFormat(APP_LOCALE, { hour: "2-digit", minute: "2-digit" }).format(d);
}

/** تاريخ بصيغة ISO قصيرة (للأسماء والملفات) — لا يعتمد على Locale. */
export function isoDate(value: unknown = new Date()): string {
  const d = toDate(value) ?? new Date();
  return d.toISOString().slice(0, 10);
}

/** طابع زمني آمن لأسماء الملفات: 2026-08-02_0304 */
export function fileStamp(value: unknown = new Date()): string {
  const d = toDate(value) ?? new Date();
  const iso = d.toISOString();
  return `${iso.slice(0, 10)}_${iso.slice(11, 13)}${iso.slice(14, 16)}`;
}

/** مدة بالمللي ثانية → نص عربي مختصر. */
export function formatDuration(ms: unknown, fallback = "—"): string {
  const n = toNumber(ms);
  if (n === null || n < 0) return fallback;
  if (n < 1000) return `${formatInt(n)} م.ث`;
  const sec = n / 1000;
  if (sec < 60) return `${formatNumber(sec, { max: 1 })} ثانية`;
  const min = sec / 60;
  if (min < 60) return `${formatNumber(min, { max: 1 })} دقيقة`;
  const hr = min / 60;
  if (hr < 24) return `${formatNumber(hr, { max: 1 })} ساعة`;
  return `${formatNumber(hr / 24, { max: 1 })} يوم`;
}

/** زمن نسبي: منذ ٣ ساعات / بعد يومين. */
export function formatRelative(value: unknown, fallback = "—"): string {
  const d = toDate(value);
  if (!d) return fallback;
  const diff = d.getTime() - Date.now();
  const abs = Math.abs(diff);
  const past = diff < 0;
  const text =
    abs < 60_000
      ? "أقل من دقيقة"
      : abs < 3_600_000
        ? `${formatInt(Math.round(abs / 60_000))} دقيقة`
        : abs < 86_400_000
          ? `${formatInt(Math.round(abs / 3_600_000))} ساعة`
          : `${formatInt(Math.round(abs / 86_400_000))} يوم`;
  return past ? `منذ ${text}` : `بعد ${text}`;
}

/** صنف Tailwind الموحّد للأرقام في الجداول والمؤشرات (بند 5-6). */
export const NUM_CLASS = "tabular-nums";
