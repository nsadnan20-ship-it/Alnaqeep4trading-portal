/**
 * المرحلة 4 — مستهلكو الأحداث المحصّنون ضد التكرار
 * ------------------------------------------------
 * كل مستهلك يعالج مواضيع محددة، وتُسجَّل معالجته في
 * `outbox_consumptions` بمفتاح (event_id, consumer) ⇒ التسليم المكرر
 * لا يُنتج عملًا مكررًا. المستهلكون يعيدون استخدام الإجراءات القائمة
 * (تحديث لقطات الذكاء، إعادة فهرسة البحث) بدل إنشاء محركات جديدة.
 */
import { supabase } from "@/integrations/supabase/client";
import { invalidate } from "./cache";
import { registerConsumer, type OutboxEvent } from "./outbox";

let registered = false;

/** تحديث لقطات التحليلات من البيانات التشغيلية بعد كل حدث مؤثر. */
async function refreshAnalytics(_event: OutboxEvent): Promise<void> {
  // مسار مكمّل فقط: المسار الموثوق هو مهمة قاعدة البيانات المجدولة.
  const { error } = await supabase.rpc("ai_refresh_snapshots_if_dirty", {
    _force: false,
    _source: "outbox",
  } as never);
  if (error) throw error;
  invalidate("default:ai");
  invalidate("default:reports");
}

/** إعادة فهرسة البحث تدريجيًا في الخلفية دون تعطيل النظام. */
async function reindexSearch(_event: OutboxEvent, signal: AbortSignal): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    if (signal.aborted) return;
    const { data, error } = await supabase.rpc("reindex_search", { _batch: 500 } as never);
    if (error) throw error;
    const row = (Array.isArray(data) ? data[0] : data) as { remaining?: number } | null;
    if (Number(row?.remaining ?? 0) <= 0) break;
  }
  invalidate("default:catalog");
}

/** إبطال كاش الطلبات عند أي تغيّر في دورة حياة الطلب. */
async function refreshOrdersCache(event: OutboxEvent): Promise<void> {
  invalidate("default:orders");
  const orderId = event.payload?.["order_id"];
  if (typeof orderId === "string") invalidate(`default:order:${orderId}`);
}

export function registerPlatformConsumers(): void {
  if (registered) return;
  registered = true;

  registerConsumer({
    name: "analytics.snapshots",
    topics: ["order.created.analytics", "price.changed", "import.finished"],
    handle: refreshAnalytics,
  });

  registerConsumer({
    name: "search.reindex",
    topics: ["import.reforecast"],
    handle: reindexSearch,
  });

  registerConsumer({
    name: "orders.cache",
    topics: ["order.created", "order.status_changed"],
    handle: refreshOrdersCache,
  });
}
