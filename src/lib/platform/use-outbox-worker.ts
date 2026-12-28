/**
 * المرحلة 4 — عامل الطوابير داخل جلسة الإدارة
 * -------------------------------------------
 * يعمل داخل لوحة التحكم فقط (جلسة موظف مخوّل)، ويحترم ميزانية كل طابور:
 *  • عند الإقلاع: تشغيل تعافي الأحداث العالقة مرة واحدة.
 *  • ثم دورة سحب دورية لكل طابور بمعدل قراءته الخاص.
 *  • يتوقف عند مغادرة الصفحة أو انقطاع الشبكة، ويستأنف عند العودة.
 */
import { useEffect, useRef } from "react";
import { QUEUES, queueBudget, type QueueName } from "./queues";
import { drainQueue, recoverStuckEvents } from "./outbox";
import { registerPlatformConsumers } from "./consumers";

export function useOutboxWorker(enabled: boolean): void {
  const running = useRef(false);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    registerPlatformConsumers();

    let stopped = false;
    const timers: ReturnType<typeof setInterval>[] = [];

    const tick = async (queue: QueueName) => {
      if (stopped || running.current || !navigator.onLine) return;
      running.current = true;
      try {
        await drainQueue(queue, { worker: `admin-${queue}` });
      } catch {
        /* الأخطاء المؤقتة تُعالَج في الدورة التالية أو عبر التعافي */
      } finally {
        running.current = false;
      }
    };

    void recoverStuckEvents().catch(() => undefined);

    for (const queue of QUEUES) {
      const budget = queueBudget(queue);
      timers.push(setInterval(() => void tick(queue), budget.pollIntervalMs));
    }

    return () => {
      stopped = true;
      for (const t of timers) clearInterval(t);
    };
  }, [enabled]);
}
