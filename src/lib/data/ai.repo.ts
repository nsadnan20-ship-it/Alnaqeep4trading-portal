/**
 * مستودع لقطات الذكاء الاصطناعي وتحليلات أونكس — Data Access Layer (المرحلة الرابعة).
 * كل الدوال التحليلية تبقى داخل قاعدة البيانات (RPC ذرية) — هنا مجرد توحيد للاستدعاء.
 */
import { db, unwrap, unwrapList, paginate, type PageRequest, type PageResult } from "./core";

export const aiRepo = {
  async batches(limit = 50): Promise<any[]> {
    return unwrapList(
      (await db().from("ai_sync_batches").select("*").order("created_at", { ascending: false }).limit(limit)) as any,
      "ai.batches",
    );
  },

  async snapshotPaged(table: string, req: PageRequest = {}): Promise<PageResult<any>> {
    return paginate<any>(`ai.${table}.paged`, req, (from, to) =>
      db()
        .from(table as any)
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(from, to) as any,
    );
  },

  /* --- الدوال التحليلية (RPC) --- */
  async liquidityKpis(): Promise<any> {
    const rows = unwrapList((await db().rpc("ai_liquidity_kpis" as any)) as any, "ai.liquidityKpis");
    return rows[0] ?? null;
  },
  async inventoryTurnover(months = 6): Promise<any[]> {
    return unwrapList((await db().rpc("ai_inventory_turnover" as any, { _months: months })) as any, "ai.turnover");
  },
  async salesSummary(months = 6): Promise<any[]> {
    return unwrapList((await db().rpc("ai_sales_summary" as any, { _months: months })) as any, "ai.salesSummary");
  },
  async lowStock(daysCover = 14): Promise<any[]> {
    return unwrapList((await db().rpc("ai_low_stock" as any, { _days_cover: daysCover })) as any, "ai.lowStock");
  },
  async cashiers(): Promise<any[]> {
    return unwrapList((await db().rpc("ai_cashiers_summary" as any)) as any, "ai.cashiers");
  },
  async obligations(): Promise<any[]> {
    return unwrapList((await db().rpc("ai_upcoming_obligations" as any)) as any, "ai.obligations");
  },
  async receivablesAging(): Promise<any[]> {
    return unwrapList((await db().rpc("ai_customer_receivables_aging" as any)) as any, "ai.receivables");
  },

  /* --- مزامنة المخزون (تبقى ذرية داخل قاعدة البيانات) --- */
  async previewStockSync(): Promise<any> {
    const rows = unwrapList((await db().rpc("preview_ai_stock_sync" as any)) as any, "ai.previewStockSync");
    return rows[0] ?? null;
  },
  async applyStockSync(): Promise<any> {
    const rows = unwrapList((await db().rpc("apply_ai_stock_sync" as any)) as any, "ai.applyStockSync");
    return rows[0] ?? null;
  },
  async rollbackStockSync(snapshotId: string): Promise<any> {
    const rows = unwrapList(
      (await db().rpc("rollback_ai_stock_sync" as any, { _snapshot_id: snapshotId })) as any,
      "ai.rollbackStockSync",
    );
    return rows[0] ?? null;
  },

  async alerts(limit = 100): Promise<any[]> {
    return unwrapList(
      (await db().from("ai_alerts").select("*").order("created_at", { ascending: false }).limit(limit)) as any,
      "ai.alerts",
    );
  },
  async tasks(limit = 200): Promise<any[]> {
    return unwrapList(
      (await db().from("ai_tasks").select("*").order("created_at", { ascending: false }).limit(limit)) as any,
      "ai.tasks",
    );
  },
  async upsertTask(payload: Record<string, unknown>): Promise<void> {
    unwrap((await db().from("ai_tasks").upsert(payload as any)) as any, "ai.upsertTask");
  },
};
