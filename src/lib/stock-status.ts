import { useQuery } from "@tanstack/react-query";
import { settingsQuery } from "@/lib/settings/use-settings";

export type LowStockMode = "percent" | "fixed";

export interface LowStockSettings {
  mode: LowStockMode;
  percent: number;
  fixed: number;
}

export const LOW_STOCK_DEFAULTS: LowStockSettings = { mode: "percent", percent: 10, fixed: 5 };

/**
 * المصدر الوحيد لحد تنبيه المخزون المنخفض.
 * المرحلة السادسة (بند 7-4): يقرأ من استعلام الإعدادات الموحّد
 * بدل استعلام منفصل على `admin_settings`.
 */
export function useLowStockSettings(): LowStockSettings {
  const { data } = useQuery(settingsQuery);
  if (!data) return LOW_STOCK_DEFAULTS;
  return {
    mode: data.low_stock_mode === "fixed" ? "fixed" : "percent",
    percent: Number(data.low_stock_percent ?? 10),
    fixed: Number(data.low_stock_fixed ?? 5),
  };
}

/** Effective alert threshold for one product, in units. */
export function lowStockThreshold(
  product: { stock?: number | null; stock_baseline?: number | null },
  s: LowStockSettings,
): number {
  if (s.mode === "fixed") return Math.max(0, s.fixed);
  const baseline = Math.max(Number(product.stock_baseline ?? 0), Number(product.stock ?? 0));
  return Math.max(0, Math.ceil((baseline * Math.max(0, s.percent)) / 100));
}

export type StockStatusKey = "out" | "low" | "in";

export interface StockStatus {
  key: StockStatusKey;
  label: string;
  /** tailwind classes for a pill/badge */
  cls: string;
  threshold: number;
}

/** Unified product availability status used across shop, admin and reports. */
export function getStockStatus(
  product: { stock?: number | null; stock_baseline?: number | null },
  s: LowStockSettings,
): StockStatus {
  const stock = Number(product.stock ?? 0);
  const threshold = lowStockThreshold(product, s);
  if (stock <= 0) {
    return { key: "out", label: "غير متوفر", cls: "bg-destructive/10 text-destructive ring-destructive/20", threshold };
  }
  if (stock <= threshold) {
    return { key: "low", label: "مشارف على النفاد", cls: "bg-amber-100 text-amber-800 ring-amber-200", threshold };
  }
  return { key: "in", label: "متوفر", cls: "bg-emerald-100 text-emerald-800 ring-emerald-200", threshold };
}
