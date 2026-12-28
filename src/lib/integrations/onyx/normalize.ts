/**
 * طبقة التكامل مع Onyx Pro — تطبيع مجموعات البيانات.
 * المرحلة الرابعة: فصل منطق التكامل عن مسار HTTP، بنفس السلوك تمامًا
 * (نفس الحقول، نفس التحويلات، نفس شروط الاستبعاد) حتى لا يتغير أي ناتج.
 */

export const ONYX_DATASETS = ["products", "stock", "sales", "customers"] as const;
export type OnyxDataset = (typeof ONYX_DATASETS)[number];

export const ONYX_TARGET_TABLE: Record<OnyxDataset, string> = {
  products: "ai_products_snapshot",
  stock: "ai_stock_snapshot",
  sales: "ai_sales_snapshot",
  customers: "ai_customers_snapshot",
};

export function isOnyxDataset(v: unknown): v is OnyxDataset {
  return typeof v === "string" && (ONYX_DATASETS as readonly string[]).includes(v);
}

const str = (v: unknown): string => String(v ?? "").trim();
const optStr = (v: unknown): string | null => (v ? String(v) : null);
const num = (v: unknown): number | null => (v != null ? Number(v) : null);

/** يطبّع صفوف مجموعة بيانات إلى شكل جدول اللقطة المقابل. */
export function normalizeOnyxRows(
  dataset: OnyxDataset,
  rows: Record<string, unknown>[],
  batchId: string,
): Record<string, unknown>[] {
  if (dataset === "products") {
    return rows
      .map((r: any) => ({
        batch_id: batchId,
        sku: str(r.sku),
        name: optStr(r.name),
        unit: optStr(r.unit),
        category: optStr(r.category),
        price: num(r.price),
        cost: num(r.cost),
      }))
      .filter((r) => r.sku);
  }
  if (dataset === "stock") {
    return rows
      .map((r: any) => ({
        batch_id: batchId,
        sku: str(r.sku),
        warehouse: r.warehouse ? String(r.warehouse) : "",
        quantity: r.quantity != null ? Number(r.quantity) : 0,
        snapshot_date: r.snapshot_date ?? null,
      }))
      .filter((r) => r.sku);
  }
  if (dataset === "sales") {
    return rows
      .map((r: any) => ({
        batch_id: batchId,
        sku: str(r.sku),
        sale_date: r.sale_date,
        quantity: r.quantity != null ? Number(r.quantity) : 0,
        revenue: r.revenue != null ? Number(r.revenue) : 0,
        customer_code: r.customer_code ? String(r.customer_code) : "",
      }))
      .filter((r) => r.sku && r.sale_date);
  }
  return rows
    .map((r: any) => ({
      batch_id: batchId,
      code: str(r.code),
      name: optStr(r.name),
      phone: optStr(r.phone),
      city: optStr(r.city),
      tier: optStr(r.tier),
    }))
    .filter((r) => r.code);
}

/** حدود التكامل — مصدر واحد للحقيقة، مشترك بين نقطة النهاية والاختبارات. */
export const ONYX_LIMITS = {
  MAX_ROWS: 20000,
  MAX_PAYLOAD_BYTES: 5 * 1024 * 1024,
  RATE_LIMIT_PER_MIN: 10,
} as const;
