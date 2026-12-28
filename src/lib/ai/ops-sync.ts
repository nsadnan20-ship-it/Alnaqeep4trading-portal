/**
 * تغذية الطبقة التحليلية للذكاء الاصطناعي من البيانات التشغيلية.
 * -------------------------------------------------------------
 * جداول `ai_*` طبقة مشتقة وليست مصدرًا مستقلًا: تُبنى من
 * (products, orders, order_items, profiles) عبر الدالة
 * `refresh_ai_snapshots_from_ops()` في قاعدة البيانات.
 * بيانات أونكس برو المستوردة تبقى مستقلة ولا تتأثر بهذه العملية.
 */
import { supabase } from "@/integrations/supabase/client";

const THROTTLE_MS = 2 * 60 * 1000;
let lastRun = 0;

export interface OpsSyncResult {
  products: number;
  stock: number;
  sales: number;
  movements: number;
  customers: number;
  receivables: number;
}

/**
 * يعيد بناء لقطات الذكاء من الحركة التشغيلية الحالية (تشغيل يدوي اختياري).
 * التحديث الأساسي يتم خادميًا عبر مهمة قاعدة البيانات المجدولة
 * `ai-snapshots-refresh` التي تستدعي `ai_refresh_snapshots_if_dirty`،
 * فلا تعتمد صحة البيانات على فتح صفحات الذكاء في المتصفح.
 */
export async function refreshAiSnapshots(): Promise<OpsSyncResult | null> {
  const { data, error } = await supabase.rpc("refresh_ai_snapshots_from_ops" as any);
  if (error) return null;
  lastRun = Date.now();
  const row = (Array.isArray(data) ? data[0] : data) as any;
  if (!row) return null;
  return {
    products: Number(row.products ?? 0),
    stock: Number(row.stock ?? 0),
    sales: Number(row.sales ?? 0),
    movements: Number(row.movements ?? 0),
    customers: Number(row.customers ?? 0),
    receivables: Number(row.receivables ?? 0),
  };
}

/** تحديث خفيف عند فتح شاشات الذكاء — محدود بمعدل زمني لتفادي التكرار. */
export async function refreshAiSnapshotsThrottled(): Promise<OpsSyncResult | null> {
  if (Date.now() - lastRun < THROTTLE_MS) return null;
  lastRun = Date.now();
  return refreshAiSnapshots();
}
