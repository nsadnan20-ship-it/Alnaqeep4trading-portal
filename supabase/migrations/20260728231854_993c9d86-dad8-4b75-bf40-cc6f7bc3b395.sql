
-- Deduplicate BEFORE creating unique indexes (keep newest by created_at per key)
WITH d AS (
  SELECT id, ROW_NUMBER() OVER (
    PARTITION BY sku, COALESCE(movement_date, DATE '1970-01-01'),
                 COALESCE(movement_type,''), COALESCE(reference,'')
    ORDER BY created_at DESC
  ) rn FROM public.ai_stock_movements_snapshot
) DELETE FROM public.ai_stock_movements_snapshot WHERE id IN (SELECT id FROM d WHERE rn > 1);

WITH d AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY sku ORDER BY created_at DESC) rn
  FROM public.ai_products_snapshot
) DELETE FROM public.ai_products_snapshot WHERE id IN (SELECT id FROM d WHERE rn > 1);

WITH d AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY code ORDER BY created_at DESC) rn
  FROM public.ai_customers_snapshot
) DELETE FROM public.ai_customers_snapshot WHERE id IN (SELECT id FROM d WHERE rn > 1);

WITH d AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY sku, COALESCE(warehouse,'') ORDER BY created_at DESC) rn
  FROM public.ai_stock_snapshot
) DELETE FROM public.ai_stock_snapshot WHERE id IN (SELECT id FROM d WHERE rn > 1);

WITH d AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY sku, sale_date, COALESCE(customer_code,'') ORDER BY created_at DESC) rn
  FROM public.ai_sales_snapshot
) DELETE FROM public.ai_sales_snapshot WHERE id IN (SELECT id FROM d WHERE rn > 1);

WITH d AS (
  SELECT id, ROW_NUMBER() OVER (
    PARTITION BY sku, COALESCE(purchase_date, DATE '1970-01-01'), COALESCE(supplier_code,'')
    ORDER BY created_at DESC
  ) rn FROM public.ai_purchases_snapshot
) DELETE FROM public.ai_purchases_snapshot WHERE id IN (SELECT id FROM d WHERE rn > 1);

WITH d AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY supplier_code, COALESCE(invoice_ref,'') ORDER BY created_at DESC) rn
  FROM public.ai_supplier_obligations_snapshot
) DELETE FROM public.ai_supplier_obligations_snapshot WHERE id IN (SELECT id FROM d WHERE rn > 1);

WITH d AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY customer_code, COALESCE(invoice_ref,'') ORDER BY created_at DESC) rn
  FROM public.ai_customer_receivables_snapshot
) DELETE FROM public.ai_customer_receivables_snapshot WHERE id IN (SELECT id FROM d WHERE rn > 1);

WITH d AS (
  SELECT id, ROW_NUMBER() OVER (
    PARTITION BY cashier_code, COALESCE(movement_date, DATE '1970-01-01'), COALESCE(reference,'')
    ORDER BY created_at DESC
  ) rn FROM public.ai_cashiers_snapshot
) DELETE FROM public.ai_cashiers_snapshot WHERE id IN (SELECT id FROM d WHERE rn > 1);

-- Backfill NULLs and enforce defaults/NOT NULL (idempotent)
UPDATE public.ai_stock_snapshot SET warehouse = '' WHERE warehouse IS NULL;
ALTER TABLE public.ai_stock_snapshot ALTER COLUMN warehouse SET DEFAULT '';
ALTER TABLE public.ai_stock_snapshot ALTER COLUMN warehouse SET NOT NULL;

UPDATE public.ai_sales_snapshot SET customer_code = '' WHERE customer_code IS NULL;
ALTER TABLE public.ai_sales_snapshot ALTER COLUMN customer_code SET DEFAULT '';
ALTER TABLE public.ai_sales_snapshot ALTER COLUMN customer_code SET NOT NULL;

UPDATE public.ai_purchases_snapshot SET supplier_code = '' WHERE supplier_code IS NULL;
UPDATE public.ai_purchases_snapshot SET purchase_date = DATE '1970-01-01' WHERE purchase_date IS NULL;
ALTER TABLE public.ai_purchases_snapshot ALTER COLUMN supplier_code SET DEFAULT '';
ALTER TABLE public.ai_purchases_snapshot ALTER COLUMN supplier_code SET NOT NULL;
ALTER TABLE public.ai_purchases_snapshot ALTER COLUMN purchase_date SET DEFAULT DATE '1970-01-01';
ALTER TABLE public.ai_purchases_snapshot ALTER COLUMN purchase_date SET NOT NULL;

UPDATE public.ai_stock_movements_snapshot SET movement_type = '' WHERE movement_type IS NULL;
UPDATE public.ai_stock_movements_snapshot SET reference = '' WHERE reference IS NULL;
UPDATE public.ai_stock_movements_snapshot SET movement_date = DATE '1970-01-01' WHERE movement_date IS NULL;
ALTER TABLE public.ai_stock_movements_snapshot ALTER COLUMN movement_type SET DEFAULT '';
ALTER TABLE public.ai_stock_movements_snapshot ALTER COLUMN movement_type SET NOT NULL;
ALTER TABLE public.ai_stock_movements_snapshot ALTER COLUMN reference SET DEFAULT '';
ALTER TABLE public.ai_stock_movements_snapshot ALTER COLUMN reference SET NOT NULL;
ALTER TABLE public.ai_stock_movements_snapshot ALTER COLUMN movement_date SET DEFAULT DATE '1970-01-01';
ALTER TABLE public.ai_stock_movements_snapshot ALTER COLUMN movement_date SET NOT NULL;

UPDATE public.ai_supplier_obligations_snapshot SET invoice_ref = '' WHERE invoice_ref IS NULL;
ALTER TABLE public.ai_supplier_obligations_snapshot ALTER COLUMN invoice_ref SET DEFAULT '';
ALTER TABLE public.ai_supplier_obligations_snapshot ALTER COLUMN invoice_ref SET NOT NULL;

UPDATE public.ai_customer_receivables_snapshot SET invoice_ref = '' WHERE invoice_ref IS NULL;
ALTER TABLE public.ai_customer_receivables_snapshot ALTER COLUMN invoice_ref SET DEFAULT '';
ALTER TABLE public.ai_customer_receivables_snapshot ALTER COLUMN invoice_ref SET NOT NULL;

UPDATE public.ai_cashiers_snapshot SET reference = '' WHERE reference IS NULL;
UPDATE public.ai_cashiers_snapshot SET movement_date = DATE '1970-01-01' WHERE movement_date IS NULL;
ALTER TABLE public.ai_cashiers_snapshot ALTER COLUMN reference SET DEFAULT '';
ALTER TABLE public.ai_cashiers_snapshot ALTER COLUMN reference SET NOT NULL;
ALTER TABLE public.ai_cashiers_snapshot ALTER COLUMN movement_date SET DEFAULT DATE '1970-01-01';
ALTER TABLE public.ai_cashiers_snapshot ALTER COLUMN movement_date SET NOT NULL;

-- Unique indexes (idempotent)
CREATE UNIQUE INDEX IF NOT EXISTS ai_products_snapshot_sku_key ON public.ai_products_snapshot(sku);
CREATE UNIQUE INDEX IF NOT EXISTS ai_customers_snapshot_code_key ON public.ai_customers_snapshot(code);
CREATE UNIQUE INDEX IF NOT EXISTS ai_stock_snapshot_key ON public.ai_stock_snapshot(sku, warehouse);
CREATE UNIQUE INDEX IF NOT EXISTS ai_sales_snapshot_key ON public.ai_sales_snapshot(sku, sale_date, customer_code);
CREATE UNIQUE INDEX IF NOT EXISTS ai_purchases_snapshot_key ON public.ai_purchases_snapshot(sku, purchase_date, supplier_code);
CREATE UNIQUE INDEX IF NOT EXISTS ai_stock_movements_snapshot_key
  ON public.ai_stock_movements_snapshot(sku, movement_date, movement_type, reference);
CREATE UNIQUE INDEX IF NOT EXISTS ai_supplier_obligations_snapshot_key
  ON public.ai_supplier_obligations_snapshot(supplier_code, invoice_ref);
CREATE UNIQUE INDEX IF NOT EXISTS ai_customer_receivables_snapshot_key
  ON public.ai_customer_receivables_snapshot(customer_code, invoice_ref);
CREATE UNIQUE INDEX IF NOT EXISTS ai_cashiers_snapshot_key
  ON public.ai_cashiers_snapshot(cashier_code, movement_date, reference);

-- Al-Amri Store bulk import keys
CREATE UNIQUE INDEX IF NOT EXISTS products_sku_key ON public.products(sku) WHERE sku IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS categories_name_key ON public.categories(name);
CREATE UNIQUE INDEX IF NOT EXISTS product_prices_product_tier_key ON public.product_prices(product_id, tier);
