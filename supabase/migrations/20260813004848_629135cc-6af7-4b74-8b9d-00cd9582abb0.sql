-- Phase 7: targeted indexes for the two slowest PostgREST queries
CREATE INDEX IF NOT EXISTS idx_products_live_sku
  ON public.products (sku ASC NULLS LAST)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_products_active_live_sku
  ON public.products (sku ASC NULLS LAST)
  WHERE is_active = true AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_product_prices_tier_product
  ON public.product_prices (tier, product_id);

ANALYZE public.products;
ANALYZE public.product_prices;