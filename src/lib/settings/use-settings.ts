/**
 * خدمة الإعدادات المركزية — المرحلة السادسة (بند 7-4 و 7-5)
 * ---------------------------------------------------------
 * نقطة واحدة لقراءة `admin_settings` بدل تكرار الاستعلام في كل صفحة.
 * تُحقن أيضًا إعدادات العملة في طبقة التنسيق المركزية.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { settingsRepo } from "@/lib/data";
import { qk, CACHE } from "@/lib/query/keys";
import { setCurrencyConfig } from "@/lib/format";

export interface AppSettings {
  store_name: string;
  
  whatsapp_number: string;
  daily_offer: string | null;
  currency_code: string;
  currency_symbol: string;
  currency_decimals: number;
  low_stock_mode: string;
  low_stock_fixed: number;
  low_stock_percent: number;
  visibility_min_stock: number;
  visibility_use_min_stock: boolean;
  visibility_use_whitelist: boolean;
  theme_preset: string;
  theme_custom: unknown;
  [key: string]: unknown;
}

/** خيارات الاستعلام الموحّدة للإعدادات — تُستخدم في الصفحات والـ loaders. */
export const settingsQuery = {
  queryKey: qk.settings(),
  queryFn: async () => (await settingsRepo.get()) as AppSettings | null,
  ...CACHE.static,
};

/**
 * Hook الإعدادات الموحّد. يستبدل كل استدعاء مباشر لـ
 * `supabase.from("admin_settings")` داخل المكوّنات.
 */
export function useSettings() {
  const q = useQuery(settingsQuery);
  const settings = q.data ?? null;

  useEffect(() => {
    if (!settings) return;
    setCurrencyConfig({
      code: settings.currency_code,
      symbol: settings.currency_symbol,
      decimals: settings.currency_decimals,
    });
  }, [settings?.currency_code, settings?.currency_symbol, settings?.currency_decimals]);

  return { settings, isLoading: q.isLoading, error: q.error, refetch: q.refetch };
}

/** إبطال ذاكرة الإعدادات بعد أي تعديل. */
export function useInvalidateSettings() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: qk.settings() });
}
