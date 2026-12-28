/**
 * قائمة المزامنة الآمنة — قاعدة «الحفظ والاستمرار التلقائي عند الانقطاع».
 *
 * - كل عملية لها معرّف فريد ثابت (idempotency key) يُمنع تنفيذها مرتين.
 * - الحالات: معلّق (pending)، جارٍ الإرسال (sending)، تم (done)، فشل (failed).
 * - إعادة المحاولة تلقائية عند عودة الاتصال مع تراجع زمني.
 * - قبل أي إعادة إرسال يُستدعى `verify` للتأكد ألّا تكون العملية نُفِّذت فعلًا.
 */
import { loadLocal, saveLocal } from "./storage";

export type SyncStatus = "pending" | "sending" | "done" | "failed";

export interface SyncOp<P = unknown> {
  /** معرّف فريد للعملية — أساس منع التكرار. */
  id: string;
  type: string;
  label: string;
  payload: P;
  status: SyncStatus;
  attempts: number;
  error?: string | undefined;
  createdAt: number;
  updatedAt: number;
  /** يتطلب جلسة مُصادَقة صالحة قبل الإرسال. */
  requiresAuth: boolean;
}

export interface SyncHandler<P = any> {
  /** تنفيذ العملية على الخادم. يرمي خطأ عند الفشل. */
  execute: (payload: P, op: SyncOp<P>) => Promise<void>;
  /** فحص اختياري: هل نُفِّذت العملية فعلًا على الخادم؟ يمنع الازدواج. */
  verify?: (payload: P, op: SyncOp<P>) => Promise<boolean>;
}

const QUEUE_KEY = "sync-queue";
const LOG_KEY = "sync-log";
const MAX_LOG = 50;
const MAX_ATTEMPTS = 8;

const handlers = new Map<string, SyncHandler>();
const listeners = new Set<() => void>();

let queue: SyncOp[] = [];
let log: SyncOp[] = [];
let loaded = false;
let flushing = false;
/** بوابة تُغلق عند انتهاء الجلسة: تبقى العمليات محفوظة بلا إرسال. */
let authGate: () => boolean = () => true;

function load() {
  if (loaded || typeof window === "undefined") return;
  queue = loadLocal<SyncOp[]>(QUEUE_KEY) ?? [];
  log = loadLocal<SyncOp[]>(LOG_KEY) ?? [];
  // أي عملية بقيت "جارٍ الإرسال" بعد إغلاق المتصفح تعود «معلّقة».
  queue = queue.map((o) => (o.status === "sending" ? { ...o, status: "pending" as const } : o));
  loaded = true;
}

function persist() {
  saveLocal(QUEUE_KEY, queue);
  saveLocal(LOG_KEY, log.slice(0, MAX_LOG));
  listeners.forEach((l) => l());
}

export function registerSyncHandler<P>(type: string, handler: SyncHandler<P>) {
  handlers.set(type, handler as SyncHandler);
}

/** ضبط شرط المصادقة (تُستدعى من طبقة الجلسة). */
export function setSyncAuthGate(fn: () => boolean) {
  authGate = fn;
}

export function subscribeSync(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getSyncQueue(): SyncOp[] {
  load();
  return queue;
}

export function getSyncLog(): SyncOp[] {
  load();
  return log;
}

export function pendingCount(): number {
  load();
  return queue.filter((o) => o.status !== "done").length;
}

/**
 * إضافة عملية إلى قائمة المزامنة. `id` ثابت ⇒ الاستدعاء مرتين لا يُضيف عمليتين.
 * تُرجع العملية المحفوظة محليًا (ليست مؤكدة على الخادم بعد).
 */
export function enqueue<P>(op: {
  id?: string;
  type: string;
  label: string;
  payload: P;
  requiresAuth?: boolean;
}): SyncOp<P> {
  load();
  const id = op.id ?? (typeof crypto !== "undefined" ? crypto.randomUUID() : String(Date.now()));
  const existing = queue.find((o) => o.id === id) ?? log.find((o) => o.id === id);
  if (existing) return existing as SyncOp<P>;
  const now = Date.now();
  const item: SyncOp<P> = {
    id,
    type: op.type,
    label: op.label,
    payload: op.payload,
    status: "pending",
    attempts: 0,
    createdAt: now,
    updatedAt: now,
    requiresAuth: op.requiresAuth ?? true,
  };
  queue = [...queue, item as SyncOp];
  persist();
  void flushSyncQueue();
  return item;
}

function finish(op: SyncOp, status: SyncStatus, error?: string) {
  const updated: SyncOp = { ...op, status, error, updatedAt: Date.now() };
  if (status === "done") {
    queue = queue.filter((o) => o.id !== op.id);
    // تُمسح الحمولة بعد نجاح المزامنة، ويبقى سجل مختصر فقط.
    log = [{ ...updated, payload: null }, ...log].slice(0, MAX_LOG);
  } else {
    queue = queue.map((o) => (o.id === op.id ? updated : o));
  }
  persist();
}

function backoffReady(op: SyncOp): boolean {
  if (op.status !== "failed") return true;
  const wait = Math.min(60_000, 2000 * 2 ** Math.min(op.attempts, 5));
  return Date.now() - op.updatedAt >= wait;
}

/** محاولة إرسال كل العمليات المعلّقة. آمنة للاستدعاء المتكرر. */
export async function flushSyncQueue(): Promise<{ sent: number; failed: number }> {
  load();
  if (flushing) return { sent: 0, failed: 0 };
  if (typeof navigator !== "undefined" && !navigator.onLine) return { sent: 0, failed: 0 };
  flushing = true;
  let sent = 0;
  let failed = 0;
  try {
    for (const op of [...queue]) {
      if (op.status === "done" || op.status === "sending") continue;
      if (op.attempts >= MAX_ATTEMPTS) continue;
      if (!backoffReady(op)) continue;
      if (op.requiresAuth && !authGate()) continue;
      const handler = handlers.get(op.type);
      if (!handler) continue;

      const running: SyncOp = { ...op, status: "sending", attempts: op.attempts + 1, updatedAt: Date.now() };
      queue = queue.map((o) => (o.id === op.id ? running : o));
      persist();

      try {
        // منع الازدواج: إن كانت العملية نُفِّذت فعلًا (انقطاع بعد وصولها للخادم) نعتبرها تمّت.
        if (running.attempts > 1 && handler.verify) {
          const already = await handler.verify(running.payload, running);
          if (already) {
            finish(running, "done");
            sent++;
            continue;
          }
        }
        await handler.execute(running.payload, running);
        finish(running, "done");
        sent++;
      } catch (e: any) {
        finish(running, "failed", e?.message || "فشل الإرسال");
        failed++;
      }
    }
  } finally {
    flushing = false;
  }
  return { sent, failed };
}

/** إعادة محاولة فورية لعملية فاشلة. */
export function retryOp(id: string) {
  load();
  queue = queue.map((o) => (o.id === id ? { ...o, status: "pending" as const, updatedAt: 0, error: undefined } : o));
  persist();
  void flushSyncQueue();
}

/** إلغاء عملية معلّقة (بقرار المستخدم فقط). */
export function discardOp(id: string) {
  load();
  queue = queue.filter((o) => o.id !== id);
  persist();
}

let installed = false;

/** تشغيل محرك المزامنة: استئناف تلقائي عند عودة الاتصال ودوريًا. */
export function installSyncEngine(): () => void {
  if (typeof window === "undefined" || installed) return () => {};
  installed = true;
  load();
  const onOnline = () => void flushSyncQueue();
  window.addEventListener("online", onOnline);
  window.addEventListener("focus", onOnline);
  const timer = window.setInterval(onOnline, 30_000);
  navigator.serviceWorker?.addEventListener?.("message", (e: MessageEvent) => {
    if ((e.data as any)?.type === "flush-order-outbox") void flushSyncQueue();
  });
  if (navigator.onLine) void flushSyncQueue();
  return () => {
    window.removeEventListener("online", onOnline);
    window.removeEventListener("focus", onOnline);
    window.clearInterval(timer);
    installed = false;
  };
}

/** للاختبارات فقط. */
export function _resetSyncQueue() {
  queue = [];
  log = [];
  loaded = true;
  persist();
}
