CREATE OR REPLACE FUNCTION public.refresh_ai_snapshots_from_ops()
RETURNS TABLE(out_batch_id uuid, products integer, stock integer, sales integer, movements integer, customers integer, receivables integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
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
  -- تنظيف اللقطات الداخلية السابقة (والصفوف اليتيمة بلا دفعة) قبل إعادة البناء
  DELETE FROM public.ai_customer_receivables_snapshot r
   WHERE r.batch_id IS NULL
      OR NOT EXISTS (SELECT 1 FROM public.ai_sync_batches sb WHERE sb.id = r.batch_id)
      OR r.batch_id IN (SELECT id FROM public.ai_sync_batches WHERE source_kind = 'internal');
  DELETE FROM public.ai_sync_batches WHERE source_kind = 'internal';

  INSERT INTO public.ai_sync_batches (source, data_type, source_kind, period_start, period_end, notes)
  VALUES ('internal_ops', 'operational', 'internal', today - 180, today, 'طبقة تحليلية مشتقة من البيانات التشغيلية')
  RETURNING id INTO b;

  INSERT INTO public.ai_products_snapshot (batch_id, sku, name, unit, category, price, cost)
  SELECT b, COALESCE(NULLIF(btrim(p.sku), ''), p.id::text), p.name, p.unit, c.name,
         (SELECT pr.price FROM public.product_prices pr WHERE pr.product_id = p.id ORDER BY pr.price DESC LIMIT 1),
         NULL
    FROM public.products p
    LEFT JOIN public.categories c ON c.id = p.category_id
   WHERE p.deleted_at IS NULL
  ON CONFLICT (sku) DO UPDATE
     SET batch_id = EXCLUDED.batch_id, name = EXCLUDED.name, unit = EXCLUDED.unit,
         category = EXCLUDED.category, price = EXCLUDED.price;
  GET DIAGNOSTICS n_products = ROW_COUNT;

  INSERT INTO public.ai_stock_snapshot (batch_id, sku, warehouse, quantity, snapshot_date)
  SELECT b, COALESCE(NULLIF(btrim(p.sku), ''), p.id::text), 'main', p.stock, today
    FROM public.products p WHERE p.deleted_at IS NULL
  ON CONFLICT (sku, warehouse) DO UPDATE
     SET batch_id = EXCLUDED.batch_id, quantity = EXCLUDED.quantity, snapshot_date = EXCLUDED.snapshot_date;
  GET DIAGNOSTICS n_stock = ROW_COUNT;

  INSERT INTO public.ai_sales_snapshot (batch_id, sku, sale_date, quantity, revenue, customer_code)
  SELECT b, COALESCE(NULLIF(btrim(pr.sku), ''), oi.product_id::text), o.created_at::date,
         SUM(oi.quantity), SUM(oi.subtotal), o.user_id::text
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    LEFT JOIN public.products pr ON pr.id = oi.product_id
   WHERE o.deleted_at IS NULL AND o.status <> 'cancelled'
     AND o.created_at >= now() - interval '180 days'
   GROUP BY 2, 3, o.user_id
  ON CONFLICT (sku, sale_date, customer_code) DO UPDATE
     SET batch_id = EXCLUDED.batch_id, quantity = EXCLUDED.quantity, revenue = EXCLUDED.revenue;
  GET DIAGNOSTICS n_sales = ROW_COUNT;

  INSERT INTO public.ai_stock_movements_snapshot (batch_id, sku, movement_date, movement_type, qty_in, qty_out, balance, warehouse, reference)
  SELECT b, COALESCE(NULLIF(btrim(pr.sku), ''), oi.product_id::text), o.created_at::date, 'out', 0,
         SUM(oi.quantity), NULL, 'main', 'orders'
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    LEFT JOIN public.products pr ON pr.id = oi.product_id
   WHERE o.deleted_at IS NULL AND o.status <> 'cancelled'
     AND o.created_at >= now() - interval '180 days'
   GROUP BY 2, 3
  ON CONFLICT (sku, movement_date, movement_type, reference) DO UPDATE
     SET batch_id = EXCLUDED.batch_id, qty_out = EXCLUDED.qty_out;
  GET DIAGNOSTICS n_moves = ROW_COUNT;

  INSERT INTO public.ai_customers_snapshot (batch_id, code, name, phone, city, tier)
  SELECT b, p.id::text, p.full_name, p.phone, p.shop_name, p.tier::text
    FROM public.profiles p WHERE p.archived_at IS NULL
  ON CONFLICT (code) DO UPDATE
     SET batch_id = EXCLUDED.batch_id, name = EXCLUDED.name, phone = EXCLUDED.phone,
         city = EXCLUDED.city, tier = EXCLUDED.tier;
  GET DIAGNOSTICS n_cust = ROW_COUNT;

  INSERT INTO public.ai_customer_receivables_snapshot (batch_id, customer_code, customer_name, invoice_ref, due_date, amount, snapshot_date)
  SELECT b, o.user_id::text, MAX(pf.full_name), COALESCE(o.order_code, o.order_number::text),
         MAX((o.created_at + interval '30 days')::date), SUM(o.total), today
    FROM public.orders o
    LEFT JOIN public.profiles pf ON pf.id = o.user_id
   WHERE o.deleted_at IS NULL AND o.status NOT IN ('cancelled', 'delivered')
   GROUP BY o.user_id, COALESCE(o.order_code, o.order_number::text)
  ON CONFLICT (customer_code, invoice_ref) DO UPDATE
     SET batch_id = EXCLUDED.batch_id, amount = EXCLUDED.amount,
         due_date = EXCLUDED.due_date, snapshot_date = EXCLUDED.snapshot_date;
  GET DIAGNOSTICS n_recv = ROW_COUNT;

  UPDATE public.ai_sync_batches
     SET rows_count = n_products + n_stock + n_sales + n_moves + n_cust + n_recv
   WHERE id = b;

  RETURN QUERY SELECT b, n_products, n_stock, n_sales, n_moves, n_cust, n_recv;
END;
$fn$;

CREATE TABLE IF NOT EXISTS public.ai_refresh_state (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  dirty boolean NOT NULL DEFAULT true,
  dirty_since timestamptz,
  last_run_at timestamptz,
  last_rows integer,
  last_source text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.ai_refresh_state TO authenticated;
GRANT ALL ON public.ai_refresh_state TO service_role;
ALTER TABLE public.ai_refresh_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff can read ai refresh state" ON public.ai_refresh_state;
CREATE POLICY "staff can read ai refresh state" ON public.ai_refresh_state
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));

INSERT INTO public.ai_refresh_state (id, dirty, dirty_since)
VALUES (true, true, now()) ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.ai_mark_snapshots_dirty()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.ai_refresh_state (id, dirty, dirty_since, updated_at)
  VALUES (true, true, now(), now())
  ON CONFLICT (id) DO UPDATE
    SET dirty = true,
        dirty_since = COALESCE(public.ai_refresh_state.dirty_since, now()),
        updated_at = now();
  RETURN NULL;
END;
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['products','orders','order_items','profiles','product_prices'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_ai_dirty_%1$s ON public.%1$I', t);
    EXECUTE format(
      'CREATE TRIGGER trg_ai_dirty_%1$s AFTER INSERT OR UPDATE OR DELETE ON public.%1$I '
      'FOR EACH STATEMENT EXECUTE FUNCTION public.ai_mark_snapshots_dirty()', t);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.ai_refresh_snapshots_if_dirty(_force boolean DEFAULT false, _source text DEFAULT 'cron')
RETURNS TABLE(ran boolean, rows_total integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  st public.ai_refresh_state%ROWTYPE;
  r record;
  total integer := 0;
BEGIN
  SELECT * INTO st FROM public.ai_refresh_state WHERE id = true FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.ai_refresh_state (id, dirty, dirty_since) VALUES (true, true, now());
    SELECT * INTO st FROM public.ai_refresh_state WHERE id = true FOR UPDATE;
  END IF;

  IF NOT _force AND NOT st.dirty THEN
    RETURN QUERY SELECT false, 0;
    RETURN;
  END IF;

  SELECT * INTO r FROM public.refresh_ai_snapshots_from_ops();
  total := COALESCE(r.products,0) + COALESCE(r.stock,0) + COALESCE(r.sales,0)
         + COALESCE(r.movements,0) + COALESCE(r.customers,0) + COALESCE(r.receivables,0);

  UPDATE public.ai_refresh_state
     SET dirty = false, dirty_since = NULL, last_run_at = now(),
         last_rows = total, last_source = _source, updated_at = now()
   WHERE id = true;

  RETURN QUERY SELECT true, total;
END;
$$;

REVOKE ALL ON FUNCTION public.ai_refresh_snapshots_if_dirty(boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ai_refresh_snapshots_if_dirty(boolean, text) TO authenticated, service_role;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'ai-snapshots-refresh';
SELECT cron.schedule('ai-snapshots-refresh', '*/5 * * * *',
  $$SELECT public.ai_refresh_snapshots_if_dirty(false, 'cron')$$);

SELECT public.ai_refresh_snapshots_if_dirty(true, 'migration');