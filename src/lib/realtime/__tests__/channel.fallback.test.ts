/**
 * اختبار تكامل: تدهور البث المباشر إلى الاستقصاء (WebSocket → Polling)
 * -------------------------------------------------------------------
 * يحاكي عميل Supabase بقناة قابلة للتحكم في حالتها، ويتحقق من:
 *  1) عند CHANNEL_ERROR/TIMED_OUT يبدأ الاستقصاء الاحتياطي ويستمر إطلاق الإشعارات.
 *  2) عند عودة SUBSCRIBED يتوقف الاستقصاء فورًا (لا ازدواجية).
 *  3) عند إلغاء آخر مشترك تُغلق القناة ويتوقف كل شيء.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

type StatusCb = (status: string) => void;
const state: { cb: StatusCb | null; removed: number } = { cb: null, removed: 0 };

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    channel: () => ({
      on: () => undefined,
      subscribe: (cb: StatusCb) => {
        state.cb = cb;
        return undefined;
      },
    }),
    removeChannel: () => {
      state.removed += 1;
      return Promise.resolve("ok");
    },
  },
}));

import { subscribeShared, isPolling, activeChannels, POLLING_FALLBACK_MS } from "../channel";

describe("تدهور البث المباشر إلى الاستقصاء", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    state.cb = null;
    state.removed = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("انقطاع القناة يفعّل الاستقصاء ويستمر إطلاق الإشعارات دوريًا", () => {
    const hits: unknown[] = [];
    const unsub = subscribeShared("ch-orders", [{ table: "orders" }], (p) => hits.push(p));

    expect(isPolling("ch-orders")).toBe(false);
    state.cb?.("CHANNEL_ERROR");
    expect(isPolling("ch-orders")).toBe(true);

    vi.advanceTimersByTime(POLLING_FALLBACK_MS * 2);
    expect(hits.length).toBe(2);
    expect(hits[0]).toMatchObject({ source: "polling", channel: "ch-orders" });

    unsub();
  });

  it("استعادة الاتصال توقف الاستقصاء بلا ازدواجية", () => {
    const hits: unknown[] = [];
    const unsub = subscribeShared("ch-stock", [{ table: "products" }], (p) => hits.push(p));

    state.cb?.("TIMED_OUT");
    expect(isPolling("ch-stock")).toBe(true);
    vi.advanceTimersByTime(POLLING_FALLBACK_MS);
    expect(hits.length).toBe(1);

    state.cb?.("SUBSCRIBED");
    expect(isPolling("ch-stock")).toBe(false);
    vi.advanceTimersByTime(POLLING_FALLBACK_MS * 3);
    expect(hits.length).toBe(1);

    unsub();
  });

  it("إلغاء آخر مشترك يغلق القناة ويوقف الاستقصاء", () => {
    const unsubA = subscribeShared("ch-close", [{ table: "orders" }], () => undefined);
    const unsubB = subscribeShared("ch-close", [{ table: "orders" }], () => undefined);
    state.cb?.("CLOSED");
    expect(isPolling("ch-close")).toBe(true);

    unsubA();
    expect(activeChannels()).toContain("ch-close");
    unsubB();
    expect(activeChannels()).not.toContain("ch-close");
    expect(isPolling("ch-close")).toBe(false);
    expect(state.removed).toBe(1);
  });
});
