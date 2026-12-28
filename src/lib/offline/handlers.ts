/**
 * معالجات عمليات المزامنة — تنفيذ + تحقق يمنع تكرار العملية على الخادم.
 */
import { supabase } from "@/integrations/supabase/client";
import { registerSyncHandler } from "./sync-queue";

export interface OrderOpPayload {
  items: { product_id: string; quantity: number }[];
  notes?: string | null;
  /** طابع إنشاء العملية على الجهاز — يُستخدم في التحقق من عدم التكرار. */
  createdAt: number;
}

export interface RowUpdatePayload {
  table: string;
  id: string;
  patch: Record<string, unknown>;
}

let registered = false;

export function registerOfflineHandlers() {
  if (registered) return;
  registered = true;

  // إرسال طلب — لا يُعرض «تمت المزامنة» إلا بعد تأكيد الخادم.
  registerSyncHandler<OrderOpPayload>("order.create", {
    async execute(payload) {
      const { error } = await supabase.rpc("create_order", {
        _items: payload.items as any,
        _notes: payload.notes ?? undefined,
      });
      if (error) throw new Error(translateOrderError(error.message));
    },
    async verify(payload) {
      // منع الازدواج: هل وصل طلب مطابق فعلًا خلال نافذة زمنية قريبة من لحظة الإنشاء؟
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return false;
      const since = new Date(payload.createdAt - 120_000).toISOString();
      const { data } = await supabase
        .from("orders")
        .select("id, created_at, order_items(product_id, quantity)")
        .eq("user_id", auth.user.id)
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(10);
      if (!data?.length) return false;
      const want = signature(payload.items);
      return data.some((o: any) => signature(o.order_items ?? []) === want);
    },
  });

  // تعديل صف إداري مؤجَّل (يُستأنف بعد عودة الاتصال والتحقق من الصلاحية عبر RLS).
  registerSyncHandler<RowUpdatePayload>("row.update", {
    async execute(payload) {
      const { error } = await supabase
        .from(payload.table as any)
        .update(payload.patch as any)
        .eq("id", payload.id);
      if (error) throw new Error(error.message);
    },
    async verify(payload) {
      const cols = Object.keys(payload.patch);
      const { data } = await supabase
        .from(payload.table as any)
        .select(cols.join(","))
        .eq("id", payload.id)
        .maybeSingle();
      if (!data) return false;
      return cols.every((c) => String((data as any)[c]) === String(payload.patch[c]));
    },
  });
}

function signature(items: { product_id: string; quantity: number }[]): string {
  return [...items]
    .map((i) => `${i.product_id}:${Number(i.quantity)}`)
    .sort()
    .join("|");
}

function translateOrderError(m: string): string {
  if (m.includes("duplicate_order_rate_limit")) return "تم إرسال عدة طلبات قريبة — انتظر قليلاً";
  if (m.includes("account_not_approved")) return "حسابك قيد المراجعة";
  if (m.includes("product_unavailable")) return "منتج غير متوفر حالياً";
  return m;
}
