import { useQuery } from "@tanstack/react-query";
import { settingsQuery } from "@/lib/settings/use-settings";

export interface VisibilitySettings {
  use_min_stock: boolean;
  min_stock: number;
  use_whitelist: boolean;
}

const DEFAULTS: VisibilitySettings = {
  use_min_stock: false,
  min_stock: 0,
  use_whitelist: false,
};

/**
 * إعدادات إظهار المنتجات للعميل.
 * المرحلة السادسة (بند 7-4): مشتقة من استعلام الإعدادات الموحّد.
 */
export function useVisibility(): VisibilitySettings {
  const { data } = useQuery(settingsQuery);
  if (!data) return DEFAULTS;
  return {
    use_min_stock: !!data.visibility_use_min_stock,
    min_stock: Number(data.visibility_min_stock ?? 0),
    use_whitelist: !!data.visibility_use_whitelist,
  };
}

/** Apply visibility filters to a supabase products query builder. */
export function applyVisibility<T extends { gt: any; eq: any }>(query: T, v: VisibilitySettings): T {
  let q: any = query;
  if (v.use_min_stock) q = q.gt("stock", Math.max(0, v.min_stock - 1) === 0 ? -1 : v.min_stock - 1);
  // Simpler: stock >= min_stock
  return q;
}

/** Filter an in-memory list of products against visibility settings. */
export function filterVisible<T extends { stock?: number | null; is_customer_visible?: boolean | null }>(
  items: T[] | null | undefined,
  v: VisibilitySettings,
): T[] {
  const list = items ?? [];
  return list.filter((p) => {
    if (v.use_min_stock && Number(p.stock ?? 0) < v.min_stock) return false;
    if (v.use_whitelist && !p.is_customer_visible) return false;
    return true;
  });
}
