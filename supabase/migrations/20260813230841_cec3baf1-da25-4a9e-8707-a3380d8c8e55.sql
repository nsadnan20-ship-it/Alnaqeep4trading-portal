DROP POLICY IF EXISTS "auth read settings" ON public.admin_settings;

CREATE POLICY "staff read settings"
ON public.admin_settings
FOR SELECT
TO authenticated
USING (public.is_staff(auth.uid()) OR public.is_admin_any(auth.uid()));

CREATE OR REPLACE VIEW public.app_settings_public
WITH (security_invoker = off) AS
SELECT
  id,
  store_name,
  whatsapp_number,
  currency_code,
  currency_symbol,
  currency_decimals,
  daily_offer,
  visibility_use_min_stock,
  visibility_min_stock,
  visibility_use_whitelist,
  low_stock_mode,
  low_stock_percent,
  low_stock_fixed,
  theme_preset,
  theme_custom
FROM public.admin_settings;

GRANT SELECT ON public.app_settings_public TO authenticated, anon;