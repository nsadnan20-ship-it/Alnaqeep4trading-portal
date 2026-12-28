/**
 * المرحلة 4 — معمارية الطوابير المتخصصة وميزانية الموارد
 * ------------------------------------------------------
 * طوابير منفصلة لكل نوع عمل، ولكل طابور ميزانية موارد صريحة:
 * سقف الذاكرة، حجم الدفعة، معدل السحب، والمهلة الزمنية.
 * تجاوز الميزانية ⇒ إنهاء لطيف (Graceful Termination) ثم تحويل
 * الحدث إلى صندوق الرسائل الميتة (DLQ) عبر `outbox_fail`.
 *
 * لا يوجد محرك ثانٍ: هذه الطبقة تستهلك جدول `outbox_events` الموحد فقط.
 */

export const QUEUES = ["import", "analytics", "forecast", "ai", "export"] as const;
export type QueueName = (typeof QUEUES)[number];

export interface QueueBudget {
  /** سقف الذاكرة التقريبي للمهمة الواحدة (ميغابايت). */
  maxMemoryMB: number;
  /** عدد الأحداث المسحوبة في الدورة الواحدة. */
  batchSize: number;
  /** مهلة تنفيذ الحدث الواحد (ملي ثانية) قبل الإنهاء اللطيف. */
  timeoutMs: number;
  /** مدة عقد الإيجار على الحدث أثناء المعالجة (ثانية). */
  leaseSeconds: number;
  /** حد أعلى للمحاولات قبل DLQ. */
  maxAttempts: number;
  /** الفاصل بين الدورات (ملي ثانية) — ميزانية معدل القراءة. */
  pollIntervalMs: number;
}

export const QUEUE_BUDGETS: Record<QueueName, QueueBudget> = {
  import:    { maxMemoryMB: 256, batchSize: 5,  timeoutMs: 120_000, leaseSeconds: 180, maxAttempts: 5, pollIntervalMs: 5_000 },
  analytics: { maxMemoryMB: 128, batchSize: 20, timeoutMs: 30_000,  leaseSeconds: 60,  maxAttempts: 5, pollIntervalMs: 10_000 },
  forecast:  { maxMemoryMB: 192, batchSize: 5,  timeoutMs: 60_000,  leaseSeconds: 120, maxAttempts: 3, pollIntervalMs: 30_000 },
  ai:        { maxMemoryMB: 128, batchSize: 3,  timeoutMs: 45_000,  leaseSeconds: 90,  maxAttempts: 3, pollIntervalMs: 15_000 },
  export:    { maxMemoryMB: 64,  batchSize: 25, timeoutMs: 20_000,  leaseSeconds: 45,  maxAttempts: 5, pollIntervalMs: 5_000 },
};

export function queueBudget(queue: QueueName): QueueBudget {
  return QUEUE_BUDGETS[queue];
}

export function isQueueName(value: string): value is QueueName {
  return (QUEUES as readonly string[]).includes(value);
}

/** خطأ الإنهاء اللطيف عند تجاوز ميزانية المهمة. */
export class BudgetExceededError extends Error {
  readonly kind: "timeout" | "memory";
  constructor(kind: "timeout" | "memory", detail: string) {
    super(`budget_exceeded:${kind}:${detail}`);
    this.name = "BudgetExceededError";
    this.kind = kind;
  }
}

/**
 * تشغيل مهمة ضمن ميزانية زمنية مع إنهاء لطيف عند التجاوز.
 * لا تُلغى المهمة قسرًا (لا يمكن ذلك في JS)، لكن الحدث يُعاد للطابور
 * أو يُحوَّل إلى DLQ فورًا بدل تعليق العامل إلى الأبد.
 */
export async function runWithBudget<T>(
  budget: Pick<QueueBudget, "timeoutMs">,
  task: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const guard = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new BudgetExceededError("timeout", `${budget.timeoutMs}ms`));
    }, budget.timeoutMs);
  });
  try {
    return await Promise.race([task(controller.signal), guard]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** تأخير تصاعدي مطابق لمنطق `outbox_fail` في قاعدة البيانات. */
export function backoffSeconds(attempt: number, baseDelaySeconds = 15): number {
  return Math.max(1, baseDelaySeconds) * Math.pow(2, Math.max(0, attempt - 1));
}
