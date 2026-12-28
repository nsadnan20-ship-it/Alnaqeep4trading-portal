/**
 * مستودع التقارير — المرحلة السادسة (بند 7)
 * -----------------------------------------
 * نقل استعلامات التقارير من الصفحات إلى طبقة الوصول للبيانات.
 * لا يُستخدم `select('*')` في الاستعلامات الثقيلة: تُحدَّد الأعمدة صراحةً.
 */
import { db } from "./core";

export interface SalesOrderRow extends Record<string, unknown> {
  id: string;
  total: number;
  tier: string;
  created_at: string;
  user_id: string;
  profiles?: { full_name?: string | null; shop_name?: string | null } | null;
}

export interface SalesItemRow extends Record<string, unknown> {
  product_name: string;
  quantity: number;
  subtotal: number;
}

export interface SalesOverview {
  orders: SalesOrderRow[];
  items: SalesItemRow[];
}

const ORDER_COLS =
  "id,total,tier,created_at,user_id,profiles!orders_user_id_profiles_fkey(full_name,shop_name)";
const ITEM_COLS = "product_name,quantity,subtotal,orders!inner(created_at)";

/** حد أعلى للحماية من سحب جداول كاملة إلى المتصفح. */
const MAX_ROWS = 20_000;

export const reportsRepo = {
  /**
   * بيانات تقرير المبيعات والطلبات.
   * @param since بداية الفترة بصيغة ISO أو null لكل الفترات.
   */
  async salesOverview({ since }: { since: string | null }): Promise<SalesOverview> {
    let ordersQ = db().from("orders").select(ORDER_COLS).limit(MAX_ROWS);
    let itemsQ = db().from("order_items").select(ITEM_COLS).limit(MAX_ROWS);
    if (since) {
      ordersQ = ordersQ.gte("created_at", since);
      itemsQ = itemsQ.gte("orders.created_at", since);
    }
    const [o, i] = await Promise.all([ordersQ, itemsQ]);
    if (o.error) throw o.error;
    if (i.error) throw i.error;
    return {
      orders: (o.data ?? []) as unknown as SalesOrderRow[],
      items: (i.data ?? []) as unknown as SalesItemRow[],
    };
  },
};
