
-- ============ AI DASHBOARD v1.1 — isolated tables (ai_ prefix) ============

-- Sync batches (one row per manual upload)
CREATE TABLE public.ai_sync_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uploaded_by UUID REFERENCES auth.users(id),
  source TEXT NOT NULL DEFAULT 'onyx_pro',
  data_type TEXT NOT NULL, -- products|stock|sales|customers|prices
  period_start DATE,
  period_end DATE,
  rows_count INT DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_sync_batches TO authenticated;
GRANT ALL ON public.ai_sync_batches TO service_role;
ALTER TABLE public.ai_sync_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_batches_admin_all" ON public.ai_sync_batches FOR ALL TO authenticated
  USING (public.is_admin_any(auth.uid())) WITH CHECK (public.is_admin_any(auth.uid()));

-- Products snapshot
CREATE TABLE public.ai_products_snapshot (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES public.ai_sync_batches(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  name TEXT,
  unit TEXT,
  category TEXT,
  price NUMERIC(12,2),
  cost NUMERIC(12,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ai_products_sku_idx ON public.ai_products_snapshot(sku);
CREATE INDEX ai_products_batch_idx ON public.ai_products_snapshot(batch_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_products_snapshot TO authenticated;
GRANT ALL ON public.ai_products_snapshot TO service_role;
ALTER TABLE public.ai_products_snapshot ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_products_admin_all" ON public.ai_products_snapshot FOR ALL TO authenticated
  USING (public.is_admin_any(auth.uid())) WITH CHECK (public.is_admin_any(auth.uid()));

-- Stock snapshot
CREATE TABLE public.ai_stock_snapshot (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES public.ai_sync_batches(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  warehouse TEXT,
  quantity NUMERIC(14,3) DEFAULT 0,
  snapshot_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ai_stock_sku_idx ON public.ai_stock_snapshot(sku);
CREATE INDEX ai_stock_batch_idx ON public.ai_stock_snapshot(batch_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_stock_snapshot TO authenticated;
GRANT ALL ON public.ai_stock_snapshot TO service_role;
ALTER TABLE public.ai_stock_snapshot ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_stock_admin_all" ON public.ai_stock_snapshot FOR ALL TO authenticated
  USING (public.is_admin_any(auth.uid())) WITH CHECK (public.is_admin_any(auth.uid()));

-- Sales snapshot (last 6 months only, enforced at insert time by app)
CREATE TABLE public.ai_sales_snapshot (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES public.ai_sync_batches(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  sale_date DATE NOT NULL,
  quantity NUMERIC(14,3) DEFAULT 0,
  revenue NUMERIC(14,2) DEFAULT 0,
  customer_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ai_sales_sku_date_idx ON public.ai_sales_snapshot(sku, sale_date);
CREATE INDEX ai_sales_batch_idx ON public.ai_sales_snapshot(batch_id);
CREATE INDEX ai_sales_date_idx ON public.ai_sales_snapshot(sale_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_sales_snapshot TO authenticated;
GRANT ALL ON public.ai_sales_snapshot TO service_role;
ALTER TABLE public.ai_sales_snapshot ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_sales_admin_all" ON public.ai_sales_snapshot FOR ALL TO authenticated
  USING (public.is_admin_any(auth.uid())) WITH CHECK (public.is_admin_any(auth.uid()));

-- Customers snapshot
CREATE TABLE public.ai_customers_snapshot (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES public.ai_sync_batches(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT,
  phone TEXT,
  city TEXT,
  tier TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ai_customers_code_idx ON public.ai_customers_snapshot(code);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_customers_snapshot TO authenticated;
GRANT ALL ON public.ai_customers_snapshot TO service_role;
ALTER TABLE public.ai_customers_snapshot ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_customers_admin_all" ON public.ai_customers_snapshot FOR ALL TO authenticated
  USING (public.is_admin_any(auth.uid())) WITH CHECK (public.is_admin_any(auth.uid()));

-- AI Alerts
CREATE TABLE public.ai_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL, -- low_stock|slow_moving|price_anomaly|top_seller|forecast
  severity TEXT NOT NULL DEFAULT 'info', -- info|warning|critical
  title TEXT NOT NULL,
  body TEXT,
  meta JSONB DEFAULT '{}'::jsonb,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ai_alerts_created_idx ON public.ai_alerts(created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_alerts TO authenticated;
GRANT ALL ON public.ai_alerts TO service_role;
ALTER TABLE public.ai_alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_alerts_admin_all" ON public.ai_alerts FOR ALL TO authenticated
  USING (public.is_admin_any(auth.uid())) WITH CHECK (public.is_admin_any(auth.uid()));

-- AI Tasks
CREATE TABLE public.ai_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  priority TEXT NOT NULL DEFAULT 'medium', -- low|medium|high|urgent
  status TEXT NOT NULL DEFAULT 'pending', -- pending|in_progress|done|cancelled
  assigned_to UUID REFERENCES auth.users(id),
  due_date DATE,
  source TEXT, -- ai_generated|manual
  meta JSONB DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ai_tasks_status_idx ON public.ai_tasks(status);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_tasks TO authenticated;
GRANT ALL ON public.ai_tasks TO service_role;
ALTER TABLE public.ai_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_tasks_admin_all" ON public.ai_tasks FOR ALL TO authenticated
  USING (public.is_admin_any(auth.uid())) WITH CHECK (public.is_admin_any(auth.uid()));
CREATE TRIGGER trg_ai_tasks_updated BEFORE UPDATE ON public.ai_tasks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- AI Assistant conversation log (optional history)
CREATE TABLE public.ai_assistant_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id),
  role TEXT NOT NULL, -- user|assistant|system
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ai_assistant_user_idx ON public.ai_assistant_messages(user_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_assistant_messages TO authenticated;
GRANT ALL ON public.ai_assistant_messages TO service_role;
ALTER TABLE public.ai_assistant_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_assistant_admin_all" ON public.ai_assistant_messages FOR ALL TO authenticated
  USING (public.is_admin_any(auth.uid())) WITH CHECK (public.is_admin_any(auth.uid()));

-- Analytics helper: latest sales aggregated by SKU (last 6 months)
CREATE OR REPLACE FUNCTION public.ai_sales_summary(_months INT DEFAULT 6)
RETURNS TABLE(sku TEXT, total_qty NUMERIC, total_revenue NUMERIC, days_active INT, avg_daily NUMERIC)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.sku,
         SUM(s.quantity)::numeric AS total_qty,
         SUM(s.revenue)::numeric AS total_revenue,
         COUNT(DISTINCT s.sale_date)::int AS days_active,
         (SUM(s.quantity) / GREATEST(COUNT(DISTINCT s.sale_date),1))::numeric AS avg_daily
  FROM public.ai_sales_snapshot s
  WHERE s.sale_date >= (CURRENT_DATE - (_months || ' months')::interval)::date
  GROUP BY s.sku
  ORDER BY total_revenue DESC NULLS LAST
$$;

-- Analytics helper: low stock detection (join latest stock with latest sales)
CREATE OR REPLACE FUNCTION public.ai_low_stock(_days_cover INT DEFAULT 14)
RETURNS TABLE(sku TEXT, current_qty NUMERIC, avg_daily NUMERIC, days_left NUMERIC)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH latest_stock AS (
    SELECT DISTINCT ON (sku) sku, quantity
    FROM public.ai_stock_snapshot
    ORDER BY sku, created_at DESC
  ),
  sales AS (
    SELECT sku, (SUM(quantity) / GREATEST(COUNT(DISTINCT sale_date),1))::numeric AS avg_daily
    FROM public.ai_sales_snapshot
    WHERE sale_date >= (CURRENT_DATE - INTERVAL '90 days')
    GROUP BY sku
  )
  SELECT ls.sku, ls.quantity AS current_qty,
         COALESCE(s.avg_daily,0) AS avg_daily,
         CASE WHEN COALESCE(s.avg_daily,0) = 0 THEN NULL
              ELSE (ls.quantity / s.avg_daily)::numeric END AS days_left
  FROM latest_stock ls
  LEFT JOIN sales s ON s.sku = ls.sku
  WHERE COALESCE(s.avg_daily,0) > 0 AND (ls.quantity / s.avg_daily) <= _days_cover
  ORDER BY days_left ASC NULLS LAST
$$;
