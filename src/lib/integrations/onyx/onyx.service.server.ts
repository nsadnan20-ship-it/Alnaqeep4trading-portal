/**
 * المرحلة الخامسة — منفّذ قراءة صحة Onyx وتقرير المطابقة (خادم فقط).
 * يستخدم عميل الإدارة للقراءة فقط، ولا يُجري أي كتابة على أي جدول.
 */

import {
  ONYX_DATASETS,
  ONYX_TARGET_TABLE,
  evaluateOnyxHealth,
  reconcileStock,
  type OnyxDatasetStatus,
  type OnyxHealth,
  type ReconcileSummary,
} from "./onyx.service";
import { freshnessOf } from "@/lib/ai/thresholds";

type Admin = any;

export async function readOnyxHealth(supabaseAdmin: Admin): Promise<OnyxHealth> {
  const { data: cfg } = await supabaseAdmin
    .from("onyx_config")
    .select("enabled, api_key_hash")
    .limit(1)
    .maybeSingle();

  const datasets: OnyxDatasetStatus[] = [];
  for (const dataset of ONYX_DATASETS) {
    const { data: batch } = await supabaseAdmin
      .from("ai_sync_batches")
      .select("created_at, rows_count")
      .eq("data_type", dataset)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    datasets.push({
      dataset,
      table: ONYX_TARGET_TABLE[dataset],
      last_sync_at: batch?.created_at ?? null,
      freshness: freshnessOf(batch?.created_at ?? null),
      rows_last_batch: Number(batch?.rows_count ?? 0),
    });
  }

  const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
  const { count } = await supabaseAdmin
    .from("onyx_sync_log")
    .select("id", { count: "exact", head: true })
    .neq("status", "success")
    .gte("created_at", since);

  return evaluateOnyxHealth({
    enabled: !!cfg?.enabled,
    hasKey: !!cfg?.api_key_hash,
    datasets,
    recentFailures: Number(count ?? 0),
  });
}

export async function readOnyxReconciliation(supabaseAdmin: Admin): Promise<ReconcileSummary> {
  const { data: batch } = await supabaseAdmin
    .from("ai_sync_batches")
    .select("id")
    .eq("data_type", "stock")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!batch) {
    return {
      onyx_skus: 0, portal_skus: 0, matched: 0, different: 0,
      missing_in_portal: 0, missing_in_onyx: 0, rows: [],
    };
  }

  const { data: onyxRows } = await supabaseAdmin
    .from("ai_stock_snapshot")
    .select("sku, quantity")
    .eq("batch_id", batch.id)
    .limit(20000);

  const { data: portalRows } = await supabaseAdmin
    .from("products")
    .select("sku, barcode, stock")
    .is("deleted_at", null)
    .limit(20000);

  return reconcileStock(
    (onyxRows ?? []).map((r: any) => ({ sku: String(r.sku), quantity: Number(r.quantity ?? 0) })),
    (portalRows ?? []).map((r: any) => ({ sku: r.sku, barcode: r.barcode, stock: Number(r.stock ?? 0) })),
  );
}
