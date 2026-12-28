/**
 * المرحلة 7 — ميزانيات الأداء ومهل المهام.
 * -----------------------------------------
 * • أهداف زمنية صريحة لكل نوع عملية (P95).
 * • مهلة زمنية لكل مهمة خلفية مع إلغاء آمن.
 * • قياس فعلي للزمن وحساب P95 محلياً بلا مكتبات إضافية.
 */

/** أهداف الأداء (ميلي ثانية) — P95 كما تحدده المذكرة. */
export const PERF_TARGETS = {
  /** استعلامات القراءة عبر الواجهات الخادمية. */
  api_read_p95: 300,
  /** عمليات الكتابة/الاعتماد. */
  api_write_p95: 800,
  /** أول رسم للمعاينة داخل لوحة التحكم. */
  preview_render_p95: 1500,
} as const;

export type PerfMetric = keyof typeof PERF_TARGETS;

/** ميزانيات المهل لكل مهمة خلفية (ميلي ثانية). */
export const JOB_TIMEOUT_BUDGETS = {
  import_chunk: 30_000,
  import_job: 15 * 60_000,
  export_job: 5 * 60_000,
  ai_request: 45_000,
  analytics_sync: 2 * 60_000,
  outbox_consume: 60_000,
  restore_point: 3 * 60_000,
} as const;

export type JobKind = keyof typeof JOB_TIMEOUT_BUDGETS;

export class JobTimeoutError extends Error {
  constructor(public kind: JobKind, public budgetMs: number) {
    super(`تجاوزت المهمة «${kind}» ميزانيتها الزمنية (${budgetMs} مللي ثانية) وأُلغيت بأمان.`);
    this.name = "JobTimeoutError";
  }
}

/** تنفيذ مهمة ضمن ميزانيتها الزمنية مع إلغاء آمن. */
export async function withJobBudget<T>(
  kind: JobKind,
  fn: (signal: AbortSignal) => Promise<T>,
  budgetMs = JOB_TIMEOUT_BUDGETS[kind],
): Promise<T> {
  const ctrl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      ctrl.abort();
      reject(new JobTimeoutError(kind, budgetMs));
    }, budgetMs);
  });
  try {
    return await Promise.race([fn(ctrl.signal), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* ─────────────── قياس الزمن وحساب P95 ─────────────── */

const SAMPLE_CAP = 500;
const samples = new Map<string, number[]>();

export function recordLatency(metric: string, ms: number) {
  const arr = samples.get(metric) ?? [];
  arr.push(ms);
  if (arr.length > SAMPLE_CAP) arr.shift();
  samples.set(metric, arr);
}

export function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

export interface PerfSnapshot {
  metric: string;
  count: number;
  p50: number;
  p95: number;
  max: number;
  target: number | null;
  withinTarget: boolean;
}

export function perfSnapshot(): PerfSnapshot[] {
  return Array.from(samples.entries()).map(([metric, values]) => {
    const target = (PERF_TARGETS as Record<string, number>)[metric] ?? null;
    const p95 = percentile(values, 95);
    return {
      metric,
      count: values.length,
      p50: percentile(values, 50),
      p95,
      max: Math.max(...values),
      target,
      withinTarget: target == null ? true : p95 <= target,
    };
  });
}

export function resetPerf() {
  samples.clear();
}

/** قياس أي عملية وتسجيل زمنها تحت اسم مقياس. */
export async function measure<T>(metric: string, fn: () => Promise<T>): Promise<T> {
  const t0 = Date.now();
  try {
    return await fn();
  } finally {
    recordLatency(metric, Date.now() - t0);
  }
}

/* ─────────────── منع تحميل مجموعة بيانات كاملة في الذاكرة ─────────────── */

/** الحد الأقصى للصفوف المسموح الاحتفاظ بها دفعة واحدة في الذاكرة. */
export const MAX_ROWS_IN_MEMORY = 5_000;

export class DatasetTooLargeError extends Error {
  constructor(rows: number) {
    super(`رُفض تحميل ${rows} صفاً دفعة واحدة في الذاكرة — استخدم المعالجة على دفعات.`);
    this.name = "DatasetTooLargeError";
  }
}

export function assertStreamable(rows: number, cap = MAX_ROWS_IN_MEMORY) {
  if (rows > cap) throw new DatasetTooLargeError(rows);
}

/** معالجة على دفعات بلا تجميع النتائج كاملة في الذاكرة. */
export async function processInBatches<T>(
  items: readonly T[],
  batchSize: number,
  handler: (batch: T[], offset: number) => Promise<void>,
) {
  const size = Math.max(1, Math.min(batchSize, MAX_ROWS_IN_MEMORY));
  for (let i = 0; i < items.length; i += size) {
    await handler(items.slice(i, i + size) as T[], i);
  }
}
