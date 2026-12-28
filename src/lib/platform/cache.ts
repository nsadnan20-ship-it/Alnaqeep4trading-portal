/**
 * المرحلة 4 — حماية الكاش من الانهيار المتزامن وتدهور البث
 * -------------------------------------------------------
 * • Request Coalescing / SingleFlight: طلب واحد فقط للمفتاح الواحد مهما
 *   تزامن عدد المستدعين.
 * • TTL Jitter: نسبة عشوائية على مدة الصلاحية لمنع انتهاء الكاش دفعة واحدة.
 * • Negative Caching: تخزين قصير للنتائج الفارغة/المفقودة.
 * • مفاتيح محددة: organization:entity:entity_id:version:snapshot_id
 *   لمنع تسريب البيانات بين المؤسسات أو بين الإصدارات.
 */

export interface CacheKeyParts {
  organizationId?: string | null;
  entity: string;
  entityId?: string | null;
  version?: string | number | null;
  snapshotId?: string | null;
}

/** بناء مفتاح كاش محدد المجال (لا خلط بين المؤسسات/الإصدارات). */
export function cacheKey(parts: CacheKeyParts): string {
  const seg = (v: unknown) => (v === undefined || v === null || v === "" ? "-" : String(v));
  return [
    seg(parts.organizationId ?? "default"),
    seg(parts.entity),
    seg(parts.entityId),
    seg(parts.version),
    seg(parts.snapshotId),
  ].join(":");
}

interface Entry {
  value: unknown;
  expiresAt: number;
  negative: boolean;
}

const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();

export interface CacheOptions {
  /** مدة الصلاحية الأساسية (ملي ثانية). */
  ttlMs?: number;
  /** نسبة العشوائية على TTL (0.2 = ±20%). */
  jitterRatio?: number;
  /** مدة صلاحية النتائج الفارغة (ملي ثانية). */
  negativeTtlMs?: number;
  /** ما الذي يُعدّ نتيجة فارغة. */
  isEmpty?: (value: unknown) => boolean;
  now?: () => number;
  random?: () => number;
}

const DEFAULTS = {
  ttlMs: 60_000,
  jitterRatio: 0.2,
  negativeTtlMs: 10_000,
  isEmpty: (v: unknown) => v === null || v === undefined || (Array.isArray(v) && v.length === 0),
};

/** حساب مدة الصلاحية مع Jitter. */
export function jitteredTtl(ttlMs: number, jitterRatio = DEFAULTS.jitterRatio, random: () => number = Math.random): number {
  const spread = ttlMs * Math.max(0, jitterRatio);
  return Math.max(1, Math.round(ttlMs - spread / 2 + random() * spread));
}

/**
 * قراءة عبر الكاش مع توحيد الطلبات المتوازية.
 * لا يُستدعى `loader` إلا مرة واحدة للمفتاح الواحد في اللحظة نفسها.
 */
export async function cached<T>(key: string, loader: () => Promise<T>, options: CacheOptions = {}): Promise<T> {
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;
  const isEmpty = options.isEmpty ?? DEFAULTS.isEmpty;
  const ttlMs = options.ttlMs ?? DEFAULTS.ttlMs;
  const negativeTtlMs = options.negativeTtlMs ?? DEFAULTS.negativeTtlMs;

  const hit = store.get(key);
  if (hit && hit.expiresAt > now()) return hit.value as T;

  const running = inflight.get(key);
  if (running) return running as Promise<T>;

  const promise = (async () => {
    try {
      const value = await loader();
      const empty = isEmpty(value);
      store.set(key, {
        value,
        negative: empty,
        expiresAt: now() + jitteredTtl(empty ? negativeTtlMs : ttlMs, options.jitterRatio, random),
      });
      return value;
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, promise);
  return promise as Promise<T>;
}

export function invalidate(prefix: string): number {
  let removed = 0;
  for (const key of Array.from(store.keys())) {
    if (key.startsWith(prefix)) {
      store.delete(key);
      removed += 1;
    }
  }
  return removed;
}

export function cacheStats(): { entries: number; negative: number; inflight: number } {
  let negative = 0;
  for (const e of store.values()) if (e.negative) negative += 1;
  return { entries: store.size, negative, inflight: inflight.size };
}

export function _clearCache(): void {
  store.clear();
  inflight.clear();
}
