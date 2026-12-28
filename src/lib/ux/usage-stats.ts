/**
 * إحصاءات الاستخدام (Smart Adaptive Dashboard)
 * --------------------------------------------
 * تتبّع محلي وآمن لعدد مرات فتح كل شاشة، يُستخدم لإعادة ترتيب أقسام
 * لوحة التحكم حسب الاستخدام الفعلي. لا يُخزَّن أي بيان حسّاس، ولا يُرسل للخادم.
 */
import { loadLocal, saveLocal } from "@/lib/offline/storage";

const KEY = "usage-stats";
/** أقصى عدد مفاتيح محفوظة لتجنّب نمو التخزين. */
const MAX_KEYS = 200;

export interface UsageEntry {
  count: number;
  last: number;
}

export type UsageMap = Record<string, UsageEntry>;

export function readUsage(): UsageMap {
  return loadLocal<UsageMap>(KEY) ?? {};
}

/** تسجيل زيارة لمسار/قسم. */
export function trackUsage(key: string): void {
  if (!key) return;
  const map = readUsage();
  const prev = map[key];
  map[key] = { count: (prev?.count ?? 0) + 1, last: Date.now() };
  const keys = Object.keys(map);
  if (keys.length > MAX_KEYS) {
    keys
      .sort((a, b) => (map[a].last ?? 0) - (map[b].last ?? 0))
      .slice(0, keys.length - MAX_KEYS)
      .forEach((k) => delete map[k]);
  }
  saveLocal(KEY, map);
}

/**
 * درجة الأهمية: تكرار الاستخدام مع ترجيح زمني (آخر 30 يومًا أعلى وزنًا).
 */
export function usageScore(map: UsageMap, key: string): number {
  const e = map[key];
  if (!e) return 0;
  const days = (Date.now() - (e.last ?? 0)) / 86_400_000;
  const recency = days <= 1 ? 1.6 : days <= 7 ? 1.3 : days <= 30 ? 1 : 0.6;
  return e.count * recency;
}

/** ترتيب عناصر حسب الاستخدام مع الحفاظ على الترتيب الأصلي عند التساوي. */
export function sortByUsage<T>(items: readonly T[], keyOf: (item: T) => string, map: UsageMap = readUsage()): T[] {
  return items
    .map((item, index) => ({ item, index, score: usageScore(map, keyOf(item)) }))
    .sort((a, b) => (b.score - a.score) || (a.index - b.index))
    .map((x) => x.item);
}

const ADAPTIVE_KEY = "usage-adaptive-enabled";

/** هل إعادة الترتيب التلقائي حسب الأكثر استخدامًا مفعّلة؟ (افتراضيًا: نعم) */
export function adaptiveOrderEnabled(): boolean {
  return loadLocal<boolean>(ADAPTIVE_KEY) ?? true;
}

/** تفعيل/إيقاف إعادة الترتيب التلقائي. */
export function setAdaptiveOrderEnabled(value: boolean): void {
  saveLocal(ADAPTIVE_KEY, value);
}
