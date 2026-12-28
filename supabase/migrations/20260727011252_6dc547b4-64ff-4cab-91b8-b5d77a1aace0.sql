
-- 1) Supplier obligations snapshot
CREATE TABLE public.ai_supplier_obligations_snapshot (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_code TEXT NOT NULL,
  supplier_name TEXT,
  invoice_ref TEXT,
  due_date DATE,
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  snapshot_date DATE NOT NULL DEFAULT CURRENT_DATE,
  batch_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_supplier_obligations_snapshot TO authenticated;
GRANT ALL ON public.ai_supplier_obligations_snapshot TO service_role;
ALTER TABLE public.ai_supplier_obligations_snapshot ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins manage supplier obligations"
  ON public.ai_supplier_obligations_snapshot FOR ALL TO authenticated
  USING (public.is_admin_any(auth.uid())) WITH CHECK (public.is_admin_any(auth.uid()));
CREATE INDEX idx_ai_supplier_obl_due ON public.ai_supplier_obligations_snapshot (due_date);
CREATE INDEX idx_ai_supplier_obl_supplier ON public.ai_supplier_obligations_snapshot (supplier_code);

-- 2) Cashiers / brokers movement snapshot
CREATE TABLE public.ai_cashiers_snapshot (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cashier_code TEXT NOT NULL,
  cashier_name TEXT,
  cashier_type TEXT, -- 'cashier' | 'broker'
  movement_date DATE,
  sent NUMERIC(14,2) NOT NULL DEFAULT 0,
  received NUMERIC(14,2) NOT NULL DEFAULT 0,
  pending NUMERIC(14,2) NOT NULL DEFAULT 0,
  balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  variance NUMERIC(14,2) NOT NULL DEFAULT 0,
  reference TEXT,
  snapshot_date DATE NOT NULL DEFAULT CURRENT_DATE,
  batch_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_cashiers_snapshot TO authenticated;
GRANT ALL ON public.ai_cashiers_snapshot TO service_role;
ALTER TABLE public.ai_cashiers_snapshot ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins manage cashiers snapshot"
  ON public.ai_cashiers_snapshot FOR ALL TO authenticated
  USING (public.is_admin_any(auth.uid())) WITH CHECK (public.is_admin_any(auth.uid()));
CREATE INDEX idx_ai_cashiers_code ON public.ai_cashiers_snapshot (cashier_code);
CREATE INDEX idx_ai_cashiers_date ON public.ai_cashiers_snapshot (movement_date DESC);

-- 3) Inventory turnover + frozen capital
CREATE OR REPLACE FUNCTION public.ai_inventory_turnover(_months INT DEFAULT 6)
RETURNS TABLE(
  sku TEXT,
  name TEXT,
  current_qty NUMERIC,
  avg_daily_sales NUMERIC,
  turnover_days NUMERIC,
  unit_cost NUMERIC,
  frozen_capital NUMERIC,
  velocity_class TEXT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  WITH stock AS (
    SELECT DISTINCT ON (s.sku) s.sku, s.quantity
    FROM public.ai_stock_snapshot s
    ORDER BY s.sku, s.created_at DESC
  ),
  sales AS (
    SELECT sku,
      SUM(quantity)::numeric / GREATEST(COUNT(DISTINCT sale_date),1) AS avg_daily
    FROM public.ai_sales_snapshot
    WHERE sale_date >= (CURRENT_DATE - (_months || ' months')::interval)::date
    GROUP BY sku
  ),
  prod AS (
    SELECT DISTINCT ON (sku) sku, name, cost
    FROM public.ai_products_snapshot
    ORDER BY sku, created_at DESC
  )
  SELECT
    st.sku,
    p.name,
    st.quantity AS current_qty,
    COALESCE(s.avg_daily,0) AS avg_daily_sales,
    CASE WHEN COALESCE(s.avg_daily,0) = 0 THEN NULL
         ELSE (st.quantity / s.avg_daily)::numeric END AS turnover_days,
    COALESCE(p.cost,0) AS unit_cost,
    (st.quantity * COALESCE(p.cost,0))::numeric AS frozen_capital,
    CASE
      WHEN COALESCE(s.avg_daily,0) = 0 THEN 'dead'
      WHEN (st.quantity / s.avg_daily) <= 30 THEN 'fast'
      WHEN (st.quantity / s.avg_daily) <= 90 THEN 'medium'
      WHEN (st.quantity / s.avg_daily) <= 180 THEN 'slow'
      ELSE 'stagnant'
    END AS velocity_class
  FROM stock st
  LEFT JOIN sales s ON s.sku = st.sku
  LEFT JOIN prod p ON p.sku = st.sku
  ORDER BY frozen_capital DESC NULLS LAST;
$$;

-- 4) Upcoming obligations bucketed
CREATE OR REPLACE FUNCTION public.ai_upcoming_obligations()
RETURNS TABLE(
  bucket TEXT,
  days_range TEXT,
  total_amount NUMERIC,
  invoice_count INT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  WITH latest AS (
    SELECT DISTINCT ON (supplier_code, invoice_ref)
      supplier_code, invoice_ref, due_date, amount
    FROM public.ai_supplier_obligations_snapshot
    ORDER BY supplier_code, invoice_ref, created_at DESC
  ),
  b AS (
    SELECT
      CASE
        WHEN due_date <= CURRENT_DATE THEN 'overdue'
        WHEN due_date <= CURRENT_DATE + 7 THEN 'd7'
        WHEN due_date <= CURRENT_DATE + 15 THEN 'd15'
        WHEN due_date <= CURRENT_DATE + 30 THEN 'd30'
        ELSE 'later'
      END AS bkt,
      amount
    FROM latest
    WHERE due_date IS NOT NULL
  )
  SELECT bkt AS bucket,
    CASE bkt
      WHEN 'overdue' THEN 'متأخر'
      WHEN 'd7' THEN 'خلال 7 أيام'
      WHEN 'd15' THEN 'خلال 15 يوم'
      WHEN 'd30' THEN 'خلال 30 يوم'
      ELSE 'لاحقاً'
    END AS days_range,
    SUM(amount)::numeric AS total_amount,
    COUNT(*)::int AS invoice_count
  FROM b
  GROUP BY bkt
  ORDER BY CASE bkt WHEN 'overdue' THEN 0 WHEN 'd7' THEN 1 WHEN 'd15' THEN 2 WHEN 'd30' THEN 3 ELSE 4 END;
$$;

-- 5) Cashiers summary
CREATE OR REPLACE FUNCTION public.ai_cashiers_summary()
RETURNS TABLE(
  cashier_code TEXT,
  cashier_name TEXT,
  cashier_type TEXT,
  balance NUMERIC,
  sent NUMERIC,
  received NUMERIC,
  pending NUMERIC,
  variance NUMERIC,
  last_movement DATE
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT DISTINCT ON (cashier_code)
    cashier_code,
    cashier_name,
    cashier_type,
    balance,
    sent,
    received,
    pending,
    variance,
    movement_date AS last_movement
  FROM public.ai_cashiers_snapshot
  ORDER BY cashier_code, movement_date DESC NULLS LAST, created_at DESC;
$$;

-- 6) Liquidity KPIs (single-row aggregate)
CREATE OR REPLACE FUNCTION public.ai_liquidity_kpis()
RETURNS TABLE(
  cash_on_hand NUMERIC,
  pending_incoming NUMERIC,
  variance_total NUMERIC,
  obligations_7d NUMERIC,
  obligations_30d NUMERIC,
  overdue_obligations NUMERIC,
  frozen_capital NUMERIC,
  stagnant_capital NUMERIC,
  net_position_30d NUMERIC
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  WITH cash AS (
    SELECT
      COALESCE(SUM(balance),0) AS cash_on_hand,
      COALESCE(SUM(pending),0) AS pending_incoming,
      COALESCE(SUM(variance),0) AS variance_total
    FROM public.ai_cashiers_summary()
  ),
  obl AS (
    SELECT
      COALESCE(SUM(CASE WHEN bucket IN ('overdue') THEN total_amount END),0) AS overdue_obligations,
      COALESCE(SUM(CASE WHEN bucket IN ('overdue','d7') THEN total_amount END),0) AS obligations_7d,
      COALESCE(SUM(CASE WHEN bucket IN ('overdue','d7','d15','d30') THEN total_amount END),0) AS obligations_30d
    FROM public.ai_upcoming_obligations()
  ),
  inv AS (
    SELECT
      COALESCE(SUM(frozen_capital),0) AS frozen_capital,
      COALESCE(SUM(CASE WHEN velocity_class IN ('slow','stagnant','dead') THEN frozen_capital END),0) AS stagnant_capital
    FROM public.ai_inventory_turnover(6)
  )
  SELECT
    cash.cash_on_hand,
    cash.pending_incoming,
    cash.variance_total,
    obl.obligations_7d,
    obl.obligations_30d,
    obl.overdue_obligations,
    inv.frozen_capital,
    inv.stagnant_capital,
    (cash.cash_on_hand + cash.pending_incoming - obl.obligations_30d)::numeric AS net_position_30d
  FROM cash, obl, inv;
$$;
