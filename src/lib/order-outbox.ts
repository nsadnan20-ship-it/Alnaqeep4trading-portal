// طابور الطلبات المؤجلة — يعتمد الآن على قائمة المزامنة الموحّدة (منع التكرار + إعادة المحاولة).
import { enqueue, flushSyncQueue, getSyncQueue, installSyncEngine } from "@/lib/offline/sync-queue";
import { registerOfflineHandlers } from "@/lib/offline/handlers";

export function queueOrder(items: { product_id: string; quantity: number }[], notes?: string | null) {
  registerOfflineHandlers();
  enqueue({
    type: "order.create",
    label: `طلب جديد (${items.length} صنف)`,
    payload: { items, notes: notes ?? null, createdAt: Date.now() },
  });
}

export async function flushOutbox(): Promise<number> {
  registerOfflineHandlers();
  const { sent } = await flushSyncQueue();
  return sent;
}

export function installOutboxListeners() {
  registerOfflineHandlers();
  installSyncEngine();
}

export function outboxCount() {
  return getSyncQueue().filter((o) => o.type === "order.create" && o.status !== "done").length;
}
