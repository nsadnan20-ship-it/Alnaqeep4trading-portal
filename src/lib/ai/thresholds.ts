/**
 * المرحلة الخامسة — مصدر واحد للحقيقة لمعادلات وعتبات الذكاء الاصطناعي.
 * أي شاشة أو تقرير ذكي يجب أن يستورد العتبات والمعادلات من هنا فقط،
 * حتى لا تختلف الأرقام بين لوحة وأخرى.
 * ملاحظة: هذه الطبقة حسابية بحتة — لا تكتب أي بيانات ولا تلمس جداول البوابة.
 */

export const AI_THRESHOLDS = {
  /** أيام التغطية التي يُعتبر تحتها الصنف منخفض المخزون */
  LOW_STOCK_DAYS_COVER: 14,
  /** أيام التغطية التي يُعتبر تحتها الصنف حرجًا */
  CRITICAL_DAYS_COVER: 3,
  /** حد اعتبار الصنف راكدًا (بالأيام) */
  STAGNANT_TURNOVER_DAYS: 90,
  /** نافذة التحليل الافتراضية بالأشهر */
  DEFAULT_ANALYSIS_MONTHS: 6,
  /** عمر اللقطة (بالساعات) الذي بعده تُعتبر البيانات قديمة */
  SNAPSHOT_STALE_HOURS: 48,
  /** عمر اللقطة (بالساعات) الذي بعده تُعتبر البيانات منتهية الصلاحية */
  SNAPSHOT_EXPIRED_HOURS: 168,
} as const;

export type VelocityClass = "fast" | "medium" | "slow" | "dead";

/** تصنيف سرعة الدوران — نفس المنطق المستخدم في RPC ai_inventory_turnover. */
export function velocityClass(turnoverDays: number | null): VelocityClass {
  if (turnoverDays == null) return "dead";
  if (turnoverDays <= 30) return "fast";
  if (turnoverDays <= 60) return "medium";
  if (turnoverDays <= AI_THRESHOLDS.STAGNANT_TURNOVER_DAYS) return "slow";
  return "dead";
}

/** أيام التغطية المتبقية = المخزون الحالي ÷ متوسط الطلب اليومي. */
export function daysOfCover(currentQty: number, avgDaily: number): number | null {
  if (!avgDaily || avgDaily <= 0) return null;
  return currentQty / avgDaily;
}

/** رأس المال المجمّد = الكمية × التكلفة. */
export function frozenCapital(qty: number, unitCost: number): number {
  return Math.max(0, qty) * Math.max(0, unitCost);
}

/** درجة أولوية إعادة الطلب (كلما قلّت الأيام زادت الأولوية). */
export function reorderPriority(days: number | null): "critical" | "high" | "normal" {
  if (days == null) return "normal";
  if (days <= AI_THRESHOLDS.CRITICAL_DAYS_COVER) return "critical";
  if (days <= AI_THRESHOLDS.LOW_STOCK_DAYS_COVER) return "high";
  return "normal";
}

export type FreshnessState = "fresh" | "stale" | "expired" | "missing";

/** حالة حداثة بيانات اللقطة اعتمادًا على تاريخ آخر مزامنة. */
export function freshnessOf(lastSyncIso: string | null | undefined, now = new Date()): FreshnessState {
  if (!lastSyncIso) return "missing";
  const hours = (now.getTime() - new Date(lastSyncIso).getTime()) / 3_600_000;
  if (hours <= AI_THRESHOLDS.SNAPSHOT_STALE_HOURS) return "fresh";
  if (hours <= AI_THRESHOLDS.SNAPSHOT_EXPIRED_HOURS) return "stale";
  return "expired";
}

export const FRESHNESS_LABEL: Record<FreshnessState, string> = {
  fresh: "محدّثة",
  stale: "قديمة نسبيًا",
  expired: "منتهية الصلاحية",
  missing: "لا توجد مزامنة",
};
