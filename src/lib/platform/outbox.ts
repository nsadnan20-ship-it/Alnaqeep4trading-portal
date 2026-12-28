/**
 * المرحلة 4 — الأحداث الموحدة (Transactional Outbox) والمعالجة المضمنة
 * --------------------------------------------------------------------
 * الاستراتيجية المعتمدة:
 *   At-Least-Once Delivery + Idempotent Consumers + مفاتيح أحداث فريدة
 *   = Effectively-Once Business Processing.
 *
 * • الأحداث تُكتب داخل نفس معاملة العملية عبر مشغّلات قاعدة البيانات
 *   (`trg_outbox_*`) أو عبر `outbox_emit` — لا يوجد طريق آخر.
 * • السحب عبر `outbox_claim` بعقد إيجار زمني و`FOR UPDATE SKIP LOCKED`.
 * • التأكيد عبر `outbox_ack` الذي يسجّل (event_id, consumer) بمفتاح أوّلي
 *   فريد؛ التسليم المكرر يُكتشف ولا يُعاد تنفيذ العمل.
 * • الفشل عبر `outbox_fail` بتأخير تصاعدي ثم DLQ.
 * • التعافي عبر `outbox_recover_stuck` عند إعادة التشغيل.
 */
import { supabase } from "@/integrations/supabase/client";
import {
  BudgetExceededError,
  queueBudget,
  runWithBudget,
  type QueueName,
} from "./queues";

export interface OutboxEvent {
  id: string;
  event_key: string;
  queue: QueueName;
  topic: string;
  payload: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
}

export type ConsumerHandler = (event: OutboxEvent, signal: AbortSignal) => Promise<void>;

export interface Consumer {
  /** اسم فريد للمستهلك — يُستخدم كمفتاح تحصين ضد التكرار. */
  name: string;
  /** المواضيع التي يعالجها (مطابقة كاملة أو بادئة تنتهي بـ `*`). */
  topics: string[];
  handle: ConsumerHandler;
}

const consumers = new Map<string, Consumer>();

export function registerConsumer(consumer: Consumer): void {
  consumers.set(consumer.name, consumer);
}

export function consumersFor(topic: string): Consumer[] {
  return Array.from(consumers.values()).filter((c) =>
    c.topics.some((t) => (t.endsWith("*") ? topic.startsWith(t.slice(0, -1)) : t === topic)),
  );
}

/** للاختبارات فقط. */
export function _resetConsumers(): void {
  consumers.clear();
}

export interface DrainResult {
  claimed: number;
  processed: number;
  duplicates: number;
  retried: number;
  dead: number;
}

/** دورة واحدة: سحب دفعة من الطابور ومعالجتها ضمن ميزانية الموارد. */
export async function drainQueue(
  queue: QueueName,
  opts: { worker?: string } = {},
): Promise<DrainResult> {
  const budget = queueBudget(queue);
  const result: DrainResult = { claimed: 0, processed: 0, duplicates: 0, retried: 0, dead: 0 };

  const { data, error } = await supabase.rpc("outbox_claim", {
    _queue: queue,
    _limit: budget.batchSize,
    _lease_seconds: budget.leaseSeconds,
    _worker: opts.worker ?? "web-worker",
  } as never);
  if (error) throw error;

  const events = (data ?? []) as unknown as OutboxEvent[];
  result.claimed = events.length;

  for (const event of events) {
    const targets = consumersFor(event.topic);
    if (targets.length === 0) {
      // لا مستهلك مسجّل: يُغلق الحدث بمستهلك افتراضي حتى لا يعلق في الطابور.
      await ack(event.id, "noop", { reason: "no_consumer" });
      result.processed += 1;
      continue;
    }
    try {
      for (const consumer of targets) {
        await runWithBudget(budget, (signal) => consumer.handle(event, signal));
        const fresh = await ack(event.id, consumer.name, { topic: event.topic });
        if (fresh) result.processed += 1;
        else result.duplicates += 1;
      }
    } catch (err) {
      const message =
        err instanceof BudgetExceededError ? err.message : (err as Error)?.message || "unknown_error";
      const outcome = await fail(event.id, message);
      if (outcome === "dead") result.dead += 1;
      else result.retried += 1;
    }
  }

  return result;
}

async function ack(eventId: string, consumer: string, payload: unknown): Promise<boolean> {
  const { data, error } = await supabase.rpc("outbox_ack", {
    _id: eventId,
    _consumer: consumer,
    _result: payload as never,
  } as never);
  if (error) throw error;
  return Boolean(data);
}

async function fail(eventId: string, message: string): Promise<string> {
  const { data, error } = await supabase.rpc("outbox_fail", {
    _id: eventId,
    _error: message.slice(0, 500),
  } as never);
  if (error) throw error;
  return String(data ?? "retry");
}

/** تعافي الأحداث العالقة (Outbox Recovery Drill) — يُستدعى عند الإقلاع. */
export async function recoverStuckEvents(): Promise<{ recovered: number; dead: number }> {
  const { data, error } = await supabase.rpc("outbox_recover_stuck" as never);
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as { recovered?: number; dead?: number } | null;
  return { recovered: Number(row?.recovered ?? 0), dead: Number(row?.dead ?? 0) };
}

export interface QueueStatRow {
  queue: QueueName;
  status: "pending" | "processing" | "done" | "dead";
  count: number;
  oldest: string | null;
}

export async function queueStats(): Promise<QueueStatRow[]> {
  const { data, error } = await supabase.rpc("outbox_stats" as never);
  if (error) throw error;
  return ((data ?? []) as unknown as QueueStatRow[]).map((r) => ({ ...r, count: Number(r.count) }));
}
