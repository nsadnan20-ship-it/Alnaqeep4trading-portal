/**
 * مستودع الطلبات والإشعارات — Data Access Layer (المرحلة الرابعة).
 * العمليات الذرية (إنشاء الطلب) تبقى داخل قاعدة البيانات عبر RPC `create_order`.
 */
import { db, unwrap, unwrapList, unwrapMaybe, paginate, type PageRequest, type PageResult } from "./core";

const ORDER_LIST_SELECT = "id,order_code,order_number,total,status,created_at,user_id,tier,notes";

export const ordersRepo = {
  async listPaged(
    req: PageRequest & { status?: string | null; userId?: string | null; select?: string } = {},
  ): Promise<PageResult<any>> {
    return paginate<any>("orders.listPaged", req, (from, to) => {
      let q = db().from("orders").select(req.select ?? ORDER_LIST_SELECT, { count: "exact" });
      if (req.status) q = q.eq("status", req.status as any);
      if (req.userId) q = q.eq("user_id", req.userId);
      return q.order("created_at", { ascending: false }).range(from, to) as any;
    });
  },

  async listForUser(userId: string, limit = 50): Promise<any[]> {
    return unwrapList(
      (await db()
        .from("orders")
        .select(ORDER_LIST_SELECT)
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(limit)) as any,
      "orders.listForUser",
    );
  },

  async getById(id: string): Promise<any | null> {
    return unwrapMaybe((await db().from("orders").select("*").eq("id", id).maybeSingle()) as any, "orders.getById");
  },

  async items(orderId: string): Promise<any[]> {
    return unwrapList((await db().from("order_items").select("*").eq("order_id", orderId)) as any, "orders.items");
  },

  async history(orderId: string): Promise<any[]> {
    return unwrapList(
      (await db().from("order_status_history").select("*").eq("order_id", orderId).order("created_at")) as any,
      "orders.history",
    );
  },

  async setStatus(id: string, status: string, extra: Record<string, unknown> = {}): Promise<void> {
    unwrap((await db().from("orders").update({ status, ...extra } as any).eq("id", id)) as any, "orders.setStatus");
  },

  /** إنشاء الطلب ذريًّا داخل قاعدة البيانات (RPC موجود — لم يتغير سلوكه). */
  async create(items: unknown, notes?: string | null): Promise<{ order_id: string; order_code: string }> {
    const rows = unwrap(
      (await db().rpc("create_order", { _items: items as any, _notes: notes ?? undefined })) as any,
      "orders.create",
    ) as Array<{ order_id: string; order_code: string }>;
    return rows[0]!;
  },
};

export const notificationsRepo = {
  async listAdmin(limit = 100): Promise<any[]> {
    return unwrapList(
      (await db().from("notifications").select("*").order("created_at", { ascending: false }).limit(limit)) as any,
      "notifications.listAdmin",
    );
  },
  async listForUser(userId: string, limit = 100): Promise<any[]> {
    return unwrapList(
      (await db()
        .from("notifications")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(limit)) as any,
      "notifications.listForUser",
    );
  },
  async markRead(id: string, patch: Record<string, unknown> = { read_at: new Date().toISOString() }): Promise<void> {
    unwrap(
      (await db().from("notifications").update(patch as any).eq("id", id).is("read_at", null)) as any,
      "notifications.markRead",
    );
  },
  async create(payload: Record<string, unknown>): Promise<void> {
    unwrap((await db().from("notifications").insert(payload as any)) as any, "notifications.create");
  },
};
