
ALTER TABLE public.admin_settings
  ADD COLUMN IF NOT EXISTS visibility_use_min_stock boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS visibility_min_stock integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS visibility_use_whitelist boolean NOT NULL DEFAULT false;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS is_customer_visible boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS products_customer_visible_idx
  ON public.products (is_customer_visible) WHERE is_customer_visible = true;
