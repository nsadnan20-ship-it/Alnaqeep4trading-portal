/**
 * اختبارات طبقة «الحفظ والاستمرار التلقائي عند الانقطاع».
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => map.clear(),
  } as unknown as Storage;
}

const online = { value: true };

vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {}, setInterval: () => 0, clearInterval() {} });
vi.stubGlobal("localStorage", fakeStorage());
vi.stubGlobal("navigator", { get onLine() { return online.value; } });

const storage = await import("../offline/storage");
const q = await import("../offline/sync-queue");

beforeEach(() => {
  localStorage.clear();
  q._resetSyncQueue();
  online.value = true;
});

describe("التخزين المحلي الآمن", () => {
  it("يحفظ ويسترجع البيانات مشفّرة", () => {
    storage.saveLocal("t", { a: 1, name: "طلب" });
    const raw = localStorage.getItem("alamri_offline_v1:t")!;
    expect(raw.includes("طلب")).toBe(false);
    expect(storage.loadLocal<{ a: number }>("t")?.a).toBe(1);
  });

  it("لا يحفظ كلمات المرور أو الرموز الحسّاسة", () => {
    const clean = storage.stripSensitive({ phone: "77", password: "x", access_token: "y", nested: { token: "z", ok: 1 } });
    expect(clean).toEqual({ phone: "77", nested: { ok: 1 } });
  });
});

describe("قائمة المزامنة", () => {
  it("لا تُنفَّذ العمليات دون اتصال وتبقى محفوظة", async () => {
    const exec = vi.fn();
    q.registerSyncHandler("t.op", { execute: exec });
    online.value = false;
    q.enqueue({ id: "op1", type: "t.op", label: "عملية", payload: {} });
    await q.flushSyncQueue();
    expect(exec).not.toHaveBeenCalled();
    expect(q.pendingCount()).toBe(1);
  });

  it("تستأنف تلقائيًا عند عودة الاتصال وتنتقل إلى «تم»", async () => {
    const exec = vi.fn(async () => {});
    q.registerSyncHandler("t.ok", { execute: exec });
    online.value = false;
    q.enqueue({ id: "op2", type: "t.ok", label: "عملية", payload: {} });
    online.value = true;
    await q.flushSyncQueue();
    expect(exec).toHaveBeenCalledTimes(1);
    expect(q.pendingCount()).toBe(0);
    expect(q.getSyncLog()[0]?.status).toBe("done");
  });

  it("المعرّف الفريد يمنع ازدواج العملية", async () => {
    const exec = vi.fn(async () => {});
    q.registerSyncHandler("t.dup", { execute: exec });
    q.enqueue({ id: "same", type: "t.dup", label: "عملية", payload: {} });
    q.enqueue({ id: "same", type: "t.dup", label: "عملية", payload: {} });
    await q.flushSyncQueue();
    expect(exec).toHaveBeenCalledTimes(1);
  });

  it("لا تُعاد العملية إذا تأكد تنفيذها على الخادم", async () => {
    let calls = 0;
    q.registerSyncHandler("t.verify", {
      execute: async () => { calls++; throw new Error("انقطاع"); },
      verify: async () => true,
    });
    q.enqueue({ id: "op3", type: "t.verify", label: "طلب", payload: {} });
    await q.flushSyncQueue();
    expect(q.getSyncQueue()[0]?.status).toBe("failed");
    q.retryOp("op3");
    await q.flushSyncQueue();
    expect(calls).toBe(1);
    expect(q.pendingCount()).toBe(0);
  });

  it("لا تُزامَن العمليات بعد انتهاء الجلسة حتى تسجيل الدخول مجددًا", async () => {
    const exec = vi.fn(async () => {});
    q.registerSyncHandler("t.auth", { execute: exec });
    q.setSyncAuthGate(() => false);
    q.enqueue({ id: "op4", type: "t.auth", label: "عملية", payload: {} });
    await q.flushSyncQueue();
    expect(exec).not.toHaveBeenCalled();
    expect(q.pendingCount()).toBe(1);
    q.setSyncAuthGate(() => true);
    await q.flushSyncQueue();
    expect(exec).toHaveBeenCalledTimes(1);
  });
});
