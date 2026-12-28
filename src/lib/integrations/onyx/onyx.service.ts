/**
 * المرحلة الخامسة — طبقة خدمة Onyx Pro (منطق نقي قابل للاختبار).
 * تجمّع: خريطة مجموعات البيانات، تقييم حالة التكامل (Health)،
 * ومنطق تقرير المطابقة (Reconciliation) بين لقطات Onyx وجداول البوابة.
 * لا تكتب أي بيانات ولا تلمس جداول البوابة الأساسية.
 */

import { ONYX_DATASETS, ONYX_TARGET_TABLE, type OnyxDataset } from "./normalize";
import { freshnessOf, type FreshnessState } from "@/lib/ai/thresholds";

export type OnyxHealthState = "healthy" | "degraded" | "disabled" | "unconfigured";

export interface OnyxDatasetStatus {
  dataset: OnyxDataset;
  table: string;
  last_sync_at: string | null;
  freshness: FreshnessState;
  rows_last_batch: number;
}

export interface OnyxHealthInput {
  enabled: boolean;
  hasKey: boolean;
  datasets: OnyxDatasetStatus[];
  recentFailures: number;
}

export interface OnyxHealth extends OnyxHealthInput {
  state: OnyxHealthState;
  reasons: string[];
}

/** تقييم صحة التكامل — منطق واحد يُستخدم في الشاشة والاختبارات. */
export function evaluateOnyxHealth(input: OnyxHealthInput): OnyxHealth {
  const reasons: string[] = [];
  let state: OnyxHealthState = "healthy";

  if (!input.enabled) {
    state = "disabled";
    reasons.push("التكامل متوقف عبر مفتاح الإيقاف");
  } else if (!input.hasKey) {
    state = "unconfigured";
    reasons.push("لا يوجد مفتاح API مُهيَّأ");
  } else {
    if (input.recentFailures > 0) {
      state = "degraded";
      reasons.push(`${input.recentFailures} محاولة مزامنة فاشلة/مرفوضة مؤخرًا`);
    }
    const stale = input.datasets.filter((d) => d.freshness !== "fresh");
    if (stale.length) {
      state = "degraded";
      reasons.push(`مجموعات بيانات غير محدّثة: ${stale.map((d) => d.dataset).join("، ")}`);
    }
  }
  if (!reasons.length) reasons.push("كل مجموعات البيانات محدّثة ولا توجد أخطاء");
  return { ...input, state, reasons };
}

export const ONYX_HEALTH_LABEL: Record<OnyxHealthState, string> = {
  healthy: "سليم",
  degraded: "يحتاج انتباه",
  disabled: "متوقف",
  unconfigured: "غير مُهيَّأ",
};

export interface ReconcileRow {
  sku: string;
  onyx_qty: number;
  portal_qty: number | null;
  diff: number | null;
  status: "matched" | "different" | "missing_in_portal" | "missing_in_onyx";
}

export interface ReconcileSummary {
  onyx_skus: number;
  portal_skus: number;
  matched: number;
  different: number;
  missing_in_portal: number;
  missing_in_onyx: number;
  rows: ReconcileRow[];
}

/**
 * مطابقة كميات المخزون بين لقطة Onyx وجدول الأصناف في البوابة.
 * ترتيب المطابقة الرسمي: SKU ثم الباركود — بدون أي كتابة (تقرير فقط).
 */
export function reconcileStock(
  onyx: { sku: string; quantity: number }[],
  portal: { sku: string | null; barcode: string | null; stock: number }[],
  sampleLimit = 200,
): ReconcileSummary {
  const portalMap = new Map<string, number>();
  for (const p of portal) {
    const key = (p.sku ?? p.barcode ?? "").trim();
    if (!key) continue;
    if (!portalMap.has(key)) portalMap.set(key, Number(p.stock ?? 0));
  }
  const onyxMap = new Map<string, number>();
  for (const o of onyx) {
    const key = String(o.sku ?? "").trim();
    if (!key) continue;
    onyxMap.set(key, Number(o.quantity ?? 0));
  }

  const rows: ReconcileRow[] = [];
  let matched = 0, different = 0, missingPortal = 0, missingOnyx = 0;

  for (const [sku, qty] of onyxMap) {
    const portalQty = portalMap.has(sku) ? portalMap.get(sku)! : null;
    if (portalQty == null) {
      missingPortal++;
      rows.push({ sku, onyx_qty: qty, portal_qty: null, diff: null, status: "missing_in_portal" });
    } else if (portalQty === qty) {
      matched++;
    } else {
      different++;
      rows.push({ sku, onyx_qty: qty, portal_qty: portalQty, diff: qty - portalQty, status: "different" });
    }
  }
  for (const [sku, portalQty] of portalMap) {
    if (!onyxMap.has(sku)) {
      missingOnyx++;
      rows.push({ sku, onyx_qty: 0, portal_qty: portalQty, diff: null, status: "missing_in_onyx" });
    }
  }

  return {
    onyx_skus: onyxMap.size,
    portal_skus: portalMap.size,
    matched,
    different,
    missing_in_portal: missingPortal,
    missing_in_onyx: missingOnyx,
    rows: rows.slice(0, sampleLimit),
  };
}

export { ONYX_DATASETS, ONYX_TARGET_TABLE };
export type { OnyxDataset };
