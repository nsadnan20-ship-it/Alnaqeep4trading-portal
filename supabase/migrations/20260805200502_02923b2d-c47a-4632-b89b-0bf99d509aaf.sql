
CREATE OR REPLACE FUNCTION public.refresh_ai_snapshots_from_ops()
RETURNS TABLE(batch_id uuid, products integer, stock integer, sales integer, movements integer, customers integer, receivables integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b uuid;
  today date := (now() at time zone 'utc')::date;
  n_products integer := 0;
  n_stock integer := 0;
  n_sales integer := 0;
  n_moves integer := 0;
  n_cust integer := 0;
  n_recv integer := 0;
BEGIN
  -- إزالة الطبقة المشتقة السابقة فقط (لا تمس بيانات أونكس برو أو اليدوية)
  DELETE FROM public.ai_customer_receivables_snapshot
   WHERE batch_id IN (SELECT id FROM public.ai_sync_batches WHERE source_kind = 'internal');
  DELETE FROM public.ai_sync_batches WHERE source_kind = 'internal';

  INSERT INTO public.ai_sync_batches (source, data_type, source_kind, period_start, period_end, notes)
  VALUES ('internal_ops', 'operational', 'internal', today - 180, today, 'طبقة تحليلية مشتقة من البيانات التشغيلية')
  RETURNING id INTO b;

  -- الأصناف
  INSERT INTO public.ai_products_snapshot (batch_id, sku, name, unit, category, price, cost)
  SELECT b,
         COALESCE(NULLIF(btrim(p.sku), ''), p.id::text),
         p.name, p.unit, c.name,
         (SELECT pr.price FROM public.product_prices pr WHERE pr.product_id = p.id ORDER BY pr.price DESC LIMIT 1),
         NULL
    FROM public.products p
    LEFT JOIN public.categories c ON c.id = p.category_id
   WHERE p.deleted_at IS NULL;
  GET DIAGNOSTICS n_products = ROW_COUNT;

  -- المخزون
  INSERT INTO public.ai_stock_snapshot (batch_id, sku, warehouse, quantity, snapshot_date)
  SELECT b, COALESCE(NULLIF(btrim(p.sku), ''), p.id::text), 'main', p.stock, today
    FROM public.products p
   WHERE p.deleted_at IS NULL;
  GET DIAGNOSTICS n_stock = ROW_COUNT;

  -- المبيعات (من الطلبات المؤكدة/المنفذة)
  INSERT INTO public.ai_sales_snapshot (batch_id, sku, sale_date, quantity, revenue, customer_code)
  SELECT b,
         COALESCE(NULLIF(btrim(pr.sku), ''), oi.product_id::text),
         o.created_at::date,
         SUM(oi.quantity),
         SUM(oi.subtotal),
         o.user_id::text
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    LEFT JOIN public.products pr ON pr.id = oi.product_id
   WHERE o.deleted_at IS NULL
     AND o.status NOT IN ('cancelled')
     AND o.created_at >= now() - interval '180 days'
   GROUP BY 2, 3, o.user_id;
  GET DIAGNOSTICS n_sales = ROW_COUNT;

  -- حركات المخزون الصادرة
  INSERT INTO public.ai_stock_movements_snapshot (batch_id, sku, movement_date, movement_type, qty_in, qty_out, balance, warehouse, reference)
  SELECT b,
         COALESCE(NULLIF(btrim(pr.sku), ''), oi.product_id::text),
         o.created_at::date, 'out', 0, SUM(oi.quantity), NULL, 'main',
         'orders'
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    LEFT JOIN public.products pr ON pr.id = oi.product_id
   WHERE o.deleted_at IS NULL
     AND o.status NOT IN ('cancelled')
     AND o.created_at >= now() - interval '180 days'
   GROUP BY 2, 3;
  GET DIAGNOSTICS n_moves = ROW_COUNT;

  -- العملاء
  INSERT INTO public.ai_customers_snapshot (batch_id, code, name, phone, city, tier)
  SELECT b, p.id::text, p.full_name, p.phone, p.shop_name, p.tier::text
    FROM public.profiles p
   WHERE p.archived_at IS NULL;
  GET DIAGNOSTICS n_cust = ROW_COUNT;

  -- الذمم: الطلبات غير المسلَّمة كمستحقات قيد التحصيل
  INSERT INTO public.ai_customer_receivables_snapshot (batch_id, customer_code, customer_name, invoice_ref, due_date, amount, snapshot_date)
  SELECT b, o.user_id::text, pf.full_name,
         COALESCE(o.order_code, o.order_number::text),
         (o.created_at + interval '30 days')::date,
         o.total, today
    FROM public.orders o
    LEFT JOIN public.profiles pf ON pf.id = o.user_id
   WHERE o.deleted_at IS NULL
     AND o.status NOT IN ('cancelled', 'delivered');
  GET DIAGNOSTICS n_recv = ROW_COUNT;

  UPDATE public.ai_sync_batches
     SET rows_count = n_products + n_stock + n_sales + n_moves + n_cust + n_recv
   WHERE id = b;

  RETURN QUERY SELECT b, n_products, n_stock, n_sales, n_moves, n_cust, n_recv;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_ai_snapshots_from_ops() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.refresh_ai_snapshots_from_ops() TO authenticated, service_role;

CREATE EXTENSION IF NOT EXISTS pg_cron;
