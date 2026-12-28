/**
 * المرحلة 2 — وحدة مطابقة المخزون (Stock Reconciliation Unit)
 * -----------------------------------------------------------
 * المسار الوحيد لمطابقة المخزون التحليلي (ai_stock_snapshot) مع المخزون
 * التشغيلي (products). المطابقة تتم بالمفتاح التجاري القياسي فقط:
 *   1) مطابقة قياسية دقيقة (canonical exact)
 *   2) مطابقة احتياطية متساهلة (بدون أصفار بادئة/فواصل) عند غياب الدقيقة
 *   3) ما يطابق أكثر من صنف يُعلَّم «غير فريد» ولا يُكتب إطلاقًا
 * لا يُحذف أو يُصفَّر أي صنف غائب عن اللقطة (ليست Full Dataset).
 * التنفيذ الفعلي للكتابة يبقى في دوال قاعدة البيانات الذرية القائمة.
 */
import { supabase } from "@/integrations/supabase/client";
import { looseCode, matchCode } from "./ssot";

export interface AnalyticalStockRow {
  sku: unknown;
  quantity: unknown;
  warehouse?: unknown;
}

export interface OperationalProductRow {
  id: string;
  sku: unknown;
  name?: unknown;
  stock: number;
}

export interface StockMatchChange {
  productId: string;
  sku: string;
  name: string;
  from: number;
  to: number;
  via: "exact" | "loose";
}

export interface StockMatchResult {
  analyticalSkus: number;
  matched: number;
  willUpdate: number;
  unchanged: number;
  unmatched: { sku: string; qty: number }[];
  ambiguous: { sku: string; qty: number; products: number }[];
  changes: StockMatchChange[];
}

const toQty = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = Number(String(v).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? Math.trunc(n) : null;
};

/**
 * المطابقة الحتمية (Deterministic) — دالة نقية قابلة للاختبار،
 * تُجمّع كميات نفس الصنف عبر كل المخازن قبل المقارنة.
 */
export function matchStock(
  analytical: readonly AnalyticalStockRow[],
  products: readonly OperationalProductRow[],
): StockMatchResult {
  const exact = new Map<string, OperationalProductRow[]>();
  const loose = new Map<string, OperationalProductRow[]>();
  for (const p of products) {
    const e = matchCode(p.sku);
    const l = looseCode(p.sku);
    if (e) (exact.get(e) ?? exact.set(e, []).get(e)!).push(p);
    if (l) (loose.get(l) ?? loose.set(l, []).get(l)!).push(p);
  }

  // تجميع الكميات لكل مفتاح تجاري (كل المخازن).
  const totals = new Map<string, { raw: string; qty: number }>();
  for (const r of analytical) {
    const key = matchCode(r.sku);
    if (!key) continue;
    const q = toQty(r.quantity);
    if (q == null) continue;
    const cur = totals.get(key);
    if (cur) cur.qty += q;
    else totals.set(key, { raw: String(r.sku ?? "").trim(), qty: q });
  }

  const out: StockMatchResult = {
    analyticalSkus: totals.size,
    matched: 0,
    willUpdate: 0,
    unchanged: 0,
    unmatched: [],
    ambiguous: [],
    changes: [],
  };

  for (const [key, { raw, qty }] of totals) {
    let hits = exact.get(key) ?? [];
    let via: "exact" | "loose" = "exact";
    if (!hits.length) {
      hits = loose.get(looseCode(raw)) ?? [];
      via = "loose";
    }
    if (!hits.length) {
      out.unmatched.push({ sku: raw, qty });
      continue;
    }
    if (hits.length > 1) {
      out.ambiguous.push({ sku: raw, qty, products: hits.length });
      continue;
    }
    const p = hits[0];
    out.matched++;
    const from = Number(p.stock ?? 0);
    if (from === qty) {
      out.unchanged++;
      continue;
    }
    out.willUpdate++;
    out.changes.push({
      productId: p.id,
      sku: String(p.sku ?? ""),
      name: String(p.name ?? ""),
      from,
      to: qty,
      via,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// المسار التشغيلي الوحيد (يستدعي دوال قاعدة البيانات الذرية القائمة)
// ---------------------------------------------------------------------------

export interface StockSyncPreview {
  ai_skus: number;
  matched: number;
  will_update: number;
  unchanged: number;
  unmatched: number;
  ambiguous: number;
  sample_unmatched: { sku: string; qty: number }[];
  sample_ambiguous: { sku: string; qty: number; products: number }[];
  sample_changes: { sku: string; name: string; old: number; new: number }[];
}

export async function previewStockSync(): Promise<StockSyncPreview | null> {
  const { data, error } = await supabase.rpc("preview_ai_stock_sync");
  if (error) throw error;
  return ((data as any[]) ?? [])[0] ?? null;
}

export async function applyStockSync() {
  const { data, error } = await supabase.rpc("apply_ai_stock_sync");
  if (error) throw error;
  return ((data as any[]) ?? [])[0] ?? null;
}

export async function rollbackStockSync(snapshotId: string) {
  const { error } = await supabase.rpc("rollback_ai_stock_sync", { _snapshot_id: snapshotId });
  if (error) throw error;
  return true;
}
