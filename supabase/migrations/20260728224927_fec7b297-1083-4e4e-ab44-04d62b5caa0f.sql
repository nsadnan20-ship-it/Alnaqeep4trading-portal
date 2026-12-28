
CREATE TABLE public.ai_customer_receivables_snapshot (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  customer_code text NOT NULL,
  customer_name text,
  invoice_ref text,
  due_date date,
  amount numeric NOT NULL DEFAULT 0,
  snapshot_date date NOT NULL DEFAULT CURRENT_DATE,
  batch_id uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_customer_receivables_snapshot TO authenticated;
GRANT ALL ON public.ai_customer_receivables_snapshot TO service_role;

ALTER TABLE public.ai_customer_receivables_snapshot ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ai_receivables_admin_all"
ON public.ai_customer_receivables_snapshot
FOR ALL
TO authenticated
USING (public.is_admin_any(auth.uid()))
WITH CHECK (public.is_admin_any(auth.uid()));

CREATE INDEX ai_receivables_customer_idx ON public.ai_customer_receivables_snapshot(customer_code);
CREATE INDEX ai_receivables_due_idx ON public.ai_customer_receivables_snapshot(due_date);

CREATE OR REPLACE FUNCTION public.ai_customer_receivables_aging()
RETURNS TABLE(bucket text, days_range text, total_amount numeric, invoice_count integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH latest AS (
    SELECT DISTINCT ON (customer_code, invoice_ref)
      customer_code, invoice_ref, due_date, amount
    FROM public.ai_customer_receivables_snapshot
    ORDER BY customer_code, invoice_ref, created_at DESC
  ),
  b AS (
    SELECT
      CASE
        WHEN due_date IS NULL OR due_date <= CURRENT_DATE THEN 'overdue'
        WHEN due_date <= CURRENT_DATE + 7 THEN 'd7'
        WHEN due_date <= CURRENT_DATE + 15 THEN 'd15'
        WHEN due_date <= CURRENT_DATE + 30 THEN 'd30'
        ELSE 'later'
      END AS bkt,
      amount
    FROM latest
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

DROP FUNCTION IF EXISTS public.ai_liquidity_kpis();
CREATE OR REPLACE FUNCTION public.ai_liquidity_kpis()
RETURNS TABLE(
  cash_on_hand numeric, pending_incoming numeric, variance_total numeric,
  obligations_7d numeric, obligations_30d numeric, overdue_obligations numeric,
  frozen_capital numeric, stagnant_capital numeric, net_position_30d numeric,
  receivables_total numeric, overdue_receivables numeric, receivables_30d numeric
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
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
  rec AS (
    SELECT
      COALESCE(SUM(total_amount),0) AS receivables_total,
      COALESCE(SUM(CASE WHEN bucket = 'overdue' THEN total_amount END),0) AS overdue_receivables,
      COALESCE(SUM(CASE WHEN bucket IN ('overdue','d7','d15','d30') THEN total_amount END),0) AS receivables_30d
    FROM public.ai_customer_receivables_aging()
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
    (cash.cash_on_hand + cash.pending_incoming + rec.receivables_30d - obl.obligations_30d)::numeric AS net_position_30d,
    rec.receivables_total,
    rec.overdue_receivables,
    rec.receivables_30d
  FROM cash, obl, inv, rec;
$$;
