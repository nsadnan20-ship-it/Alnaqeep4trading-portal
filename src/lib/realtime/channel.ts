/**
 * إدارة اشتراكات Realtime — المرحلة السادسة (بند 8)
 * -------------------------------------------------
 * قواعد ملزمة:
 *  - إنهاء كل اشتراك عند مغادرة الصفحة.
 *  - منع الاشتراك المكرر لنفس القناة (عدّاد مراجع لكل اسم قناة).
 *  - إعادة اتصال آمنة عند عودة الشبكة، بدون طوفان طلبات.
 *  - لا يُعتمد على Realtime لجلب البيانات التاريخية؛ يُستخدم كإشارة
 *    لإعادة الجلب فقط.
 */
import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";

interface Entry {
  channel: RealtimeChannel;
  refs: number;
  handlers: Set<(payload: unknown) => void>;
  poll?: ReturnType<typeof setInterval> | undefined;
}

/** فترة الاستقصاء الاحتياطي عند سقوط البث المباشر (ملي ثانية). */
export const POLLING_FALLBACK_MS = 15_000;

function startPolling(name: string, entry: Entry): void {
  if (entry.poll) return;
  entry.poll = setInterval(() => {
    for (const h of entry.handlers) h({ source: "polling", channel: name });
  }, POLLING_FALLBACK_MS);
}

function stopPolling(entry: Entry): void {
  if (!entry.poll) return;
  clearInterval(entry.poll);
  entry.poll = undefined;
}

/** حالة الاستقصاء الاحتياطي لقناة (للتشخيص والاختبار). */
export function isPolling(name: string): boolean {
  return Boolean(registry.get(name)?.poll);
}

const registry = new Map<string, Entry>();

export interface TableBinding {
  event?: "INSERT" | "UPDATE" | "DELETE" | "*";
  schema?: string;
  table: string;
  filter?: string;
}

/**
 * الاشتراك في قناة مسمّاة مع مشاركة القناة بين المستدعين.
 * تُرجع دالة إلغاء الاشتراك.
 */
export function subscribeShared(
  name: string,
  bindings: TableBinding[],
  onChange: (payload: unknown) => void,
): () => void {
  let entry = registry.get(name);

  if (!entry) {
    const channel = supabase.channel(name);
    const handlers = new Set<(payload: unknown) => void>();
    for (const b of bindings) {
      (channel as unknown as { on: (...a: unknown[]) => unknown }).on(
        "postgres_changes",
        { event: b.event ?? "*", schema: b.schema ?? "public", table: b.table, ...(b.filter ? { filter: b.filter } : {}) },
        (payload: unknown) => {
          for (const h of handlers) h(payload);
        },
      );
    }
    channel.subscribe((status) => {
      // تدهور البث: عند انقطاع WebSocket ننتقل تلقائيًا إلى Polling موجّه
      // لنفس القناة، ونعود للبث فور استعادة الاتصال — دون ضياع بيانات.
      const broken = status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED";
      const e = registry.get(name);
      if (!e) return;
      if (broken) startPolling(name, e);
      else stopPolling(e);
    });
    entry = { channel, refs: 0, handlers };
    registry.set(name, entry);
  }

  entry.handlers.add(onChange);
  entry.refs += 1;

  return () => {
    const e = registry.get(name);
    if (!e) return;
    e.handlers.delete(onChange);
    e.refs -= 1;
    if (e.refs <= 0) {
      stopPolling(e);
      registry.delete(name);
      void supabase.removeChannel(e.channel);
    }
  };
}

/** عدد القنوات النشطة (للتشخيص والاختبار). */
export function activeChannels(): string[] {
  return Array.from(registry.keys());
}

/**
 * Hook الاشتراك الحيّ: يشترك عند التركيب، ويلغي عند التفكيك،
 * ويعيد الجلب عند عودة الاتصال بالشبكة.
 */
export function useRealtime(
  name: string | null,
  bindings: TableBinding[],
  onChange: (payload?: unknown) => void,
  deps: unknown[] = [],
): void {
  const cb = useRef(onChange);
  cb.current = onChange;

  useEffect(() => {
    if (!name) return;
    const unsub = subscribeShared(name, bindings, (payload) => cb.current(payload));

    // إعادة اتصال آمنة: عند عودة الشبكة نُعيد الجلب مرة واحدة.
    const onOnline = () => cb.current();
    if (typeof window !== "undefined") window.addEventListener("online", onOnline);

    return () => {
      unsub();
      if (typeof window !== "undefined") window.removeEventListener("online", onOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, ...deps]);
}
