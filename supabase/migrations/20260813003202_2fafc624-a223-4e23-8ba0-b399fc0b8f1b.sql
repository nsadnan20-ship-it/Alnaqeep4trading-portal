-- =====================================================================
-- المرحلة 5: حوكمة الذكاء الاصطناعي (Deterministic Analytics + Governance)
-- =====================================================================

-- 1) دفتر الاستهلاك والتكلفة ------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_usage_ledger (
  ledger_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id text NOT NULL DEFAULT 'default',
  request_id text NOT NULL,
  feature text NOT NULL DEFAULT 'assistant',
  model_name text NOT NULL,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  estimated_cost numeric(12,6) NOT NULL DEFAULT 0,
  execution_time_ms integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'ok',
  routing_tier text NOT NULL DEFAULT 'server_sandbox',
  user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ai_usage_ledger_request_uidx ON public.ai_usage_ledger(organization_id, request_id);
CREATE INDEX IF NOT EXISTS ai_usage_ledger_created_idx ON public.ai_usage_ledger(organization_id, created_at DESC);

GRANT SELECT ON public.ai_usage_ledger TO authenticated;
GRANT ALL ON public.ai_usage_ledger TO service_role;
ALTER TABLE public.ai_usage_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read ai ledger" ON public.ai_usage_ledger
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));

-- 2) سقوف الاستهلاك ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_quotas (
  organization_id text PRIMARY KEY DEFAULT 'default',
  daily_cost_limit numeric(12,4) NOT NULL DEFAULT 5,
  monthly_cost_limit numeric(12,4) NOT NULL DEFAULT 100,
  per_request_token_limit integer NOT NULL DEFAULT 20000,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.ai_quotas(organization_id) VALUES ('default') ON CONFLICT DO NOTHING;

GRANT SELECT ON public.ai_quotas TO authenticated;
GRANT ALL ON public.ai_quotas TO service_role;
ALTER TABLE public.ai_quotas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read ai quotas" ON public.ai_quotas
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "admins manage ai quotas" ON public.ai_quotas
  FOR UPDATE TO authenticated USING (public.is_admin_any(auth.uid())) WITH CHECK (public.is_admin_any(auth.uid()));

CREATE TRIGGER ai_quotas_updated_at BEFORE UPDATE ON public.ai_quotas
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3) بطاقات التوصيات القابلة للتنفيذ ---------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_action_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id text NOT NULL DEFAULT 'default',
  card_key text NOT NULL,
  origin text NOT NULL DEFAULT 'rule',          -- rule | ai
  category text NOT NULL,                        -- stock | stagnant | margin | debt
  severity text NOT NULL DEFAULT 'medium',
  title text NOT NULL,
  entity_type text,
  entity_id text,
  entity_name text,
  why text NOT NULL,
  source_metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
  calculation text NOT NULL,
  snapshot_id text,
  confidence numeric(4,3) NOT NULL DEFAULT 1.0,
  expected_impact text NOT NULL,
  actions jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'open',           -- open | done | dismissed
  decided_by uuid,
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ai_action_cards ADD COLUMN IF NOT EXISTS card_day date NOT NULL DEFAULT CURRENT_DATE;
CREATE UNIQUE INDEX IF NOT EXISTS ai_action_cards_key_day_uidx
  ON public.ai_action_cards(organization_id, card_key, card_day);
CREATE INDEX IF NOT EXISTS ai_action_cards_status_idx ON public.ai_action_cards(status, created_at DESC);

GRANT SELECT, INSERT, UPDATE ON public.ai_action_cards TO authenticated;
GRANT ALL ON public.ai_action_cards TO service_role;
ALTER TABLE public.ai_action_cards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read action cards" ON public.ai_action_cards
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "staff update action cards" ON public.ai_action_cards
  FOR UPDATE TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));
CREATE POLICY "admins insert action cards" ON public.ai_action_cards
  FOR INSERT TO authenticated WITH CHECK (public.is_admin_any(auth.uid()));

CREATE TRIGGER ai_action_cards_updated_at BEFORE UPDATE ON public.ai_action_cards
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4) حالة السقف: تُحسب برمجياً من الدفتر ------------------------------------
CREATE OR REPLACE FUNCTION public.ai_quota_status(_org text DEFAULT 'default')
RETURNS TABLE(
  organization_id text,
  daily_cost numeric, daily_limit numeric, daily_pct numeric,
  monthly_cost numeric, monthly_limit numeric, monthly_pct numeric,
  per_request_token_limit integer,
  blocked boolean, requests_today integer
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH q AS (
    SELECT * FROM public.ai_quotas WHERE organization_id = _org
  ), d AS (
    SELECT COALESCE(SUM(estimated_cost),0) AS cost, COUNT(*)::int AS n
    FROM public.ai_usage_ledger
    WHERE organization_id = _org AND created_at >= date_trunc('day', now())
  ), m AS (
    SELECT COALESCE(SUM(estimated_cost),0) AS cost
    FROM public.ai_usage_ledger
    WHERE organization_id = _org AND created_at >= date_trunc('month', now())
  )
  SELECT _org,
         d.cost, q.daily_cost_limit,
         CASE WHEN q.daily_cost_limit > 0 THEN ROUND(100 * d.cost / q.daily_cost_limit, 2) ELSE 0 END,
         m.cost, q.monthly_cost_limit,
         CASE WHEN q.monthly_cost_limit > 0 THEN ROUND(100 * m.cost / q.monthly_cost_limit, 2) ELSE 0 END,
         q.per_request_token_limit,
         (q.enabled AND (d.cost >= q.daily_cost_limit OR m.cost >= q.monthly_cost_limit)),
         d.n
  FROM q, d, m;
$$;
REVOKE ALL ON FUNCTION public.ai_quota_status(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.ai_quota_status(text) TO authenticated, service_role;

-- 5) تسجيل الاستهلاك (محصّن ضد التكرار بمعرّف الطلب) -------------------------
CREATE OR REPLACE FUNCTION public.ai_record_usage(
  _request_id text, _model text, _input_tokens integer, _output_tokens integer,
  _cost numeric, _ms integer, _feature text DEFAULT 'assistant',
  _status text DEFAULT 'ok', _routing_tier text DEFAULT 'server_sandbox',
  _org text DEFAULT 'default'
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  INSERT INTO public.ai_usage_ledger(
    organization_id, request_id, feature, model_name, input_tokens, output_tokens,
    estimated_cost, execution_time_ms, status, routing_tier, user_id)
  VALUES (_org, _request_id, _feature, _model, COALESCE(_input_tokens,0), COALESCE(_output_tokens,0),
          COALESCE(_cost,0), COALESCE(_ms,0), _status, _routing_tier, auth.uid())
  ON CONFLICT (organization_id, request_id) DO NOTHING
  RETURNING ledger_id INTO v_id;
  RETURN v_id;
END; $$;
REVOKE ALL ON FUNCTION public.ai_record_usage(text,text,integer,integer,numeric,integer,text,text,text,text) FROM anon;
GRANT EXECUTE ON FUNCTION public.ai_record_usage(text,text,integer,integer,numeric,integer,text,text,text,text) TO authenticated, service_role;

-- 6) محرك القواعد المستقل (Rule-Based، بلا أي LLM) ---------------------------
CREATE OR REPLACE FUNCTION public.run_ai_rule_engine(_org text DEFAULT 'default')
RETURNS TABLE(rule text, cards_created integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_snapshot text := to_char(now(), 'YYYYMMDDHH24MI');
  v_stock int := 0; v_stagnant int := 0; v_debt int := 0;
BEGIN
  -- قاعدة 1: نفاد/قرب نفاد المخزون  (Stock <= low_stock_threshold)
  WITH ins AS (
    INSERT INTO public.ai_action_cards(
      organization_id, card_key, origin, category, severity, title,
      entity_type, entity_id, entity_name, why, source_metrics, calculation,
      snapshot_id, confidence, expected_impact, actions)
    SELECT _org,
      'stock:' || p.id::text,
      'rule', 'stock',
      CASE WHEN p.stock <= 0 THEN 'critical' ELSE 'high' END,
      'إجراء طلب شراء عاجل للصنف ' || p.name,
      'product', p.id::text, p.name,
      'المخزون الحالي (' || p.stock || ') بلغ أو تجاوز حد إعادة الطلب (' || p.low_stock_threshold || ').',
      jsonb_build_object('stock', p.stock, 'threshold', p.low_stock_threshold, 'sku', p.sku),
      'rule: stock (' || p.stock || ') <= low_stock_threshold (' || p.low_stock_threshold || ')',
      v_snapshot, 1.0,
      'تفادي انقطاع الصنف عن العملاء وحماية المبيعات اليومية.',
      '[{"key":"purchase_order","label":"إنشاء أمر شراء"},{"key":"view_movement","label":"عرض حركة الصنف"},{"key":"dismiss","label":"تجاهل"}]'::jsonb
    FROM public.products p
    WHERE p.is_active AND p.deleted_at IS NULL
      AND p.stock <= p.low_stock_threshold
    ORDER BY p.stock ASC
    LIMIT 40
    ON CONFLICT DO NOTHING
    RETURNING 1)
  SELECT COUNT(*)::int INTO v_stock FROM ins;

  -- قاعدة 2: الأصناف الراكدة ورأس المال المجمّد (لا مبيعات خلال 60 يوماً ومخزون > 0)
  WITH sold AS (
    SELECT DISTINCT oi.product_id
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    WHERE o.created_at >= now() - interval '60 days' AND o.deleted_at IS NULL
  ), ins AS (
    INSERT INTO public.ai_action_cards(
      organization_id, card_key, origin, category, severity, title,
      entity_type, entity_id, entity_name, why, source_metrics, calculation,
      snapshot_id, confidence, expected_impact, actions)
    SELECT _org,
      'stagnant:' || p.id::text,
      'rule', 'stagnant', 'medium',
      'معالجة ركود الصنف ' || p.name,
      'product', p.id::text, p.name,
      'لا توجد أي مبيعات لهذا الصنف خلال آخر 60 يوماً بينما يوجد مخزون قائم (' || p.stock || ').',
      jsonb_build_object('stock', p.stock, 'days_without_sales', 60, 'sku', p.sku),
      'rule: no order_items in last 60 days AND stock > 0',
      v_snapshot, 0.9,
      'تحرير رأس مال مجمّد وتقليل كلفة التخزين عبر عرض ترويجي أو إيقاف الشراء.',
      '[{"key":"create_offer","label":"إضافة عرض ترويجي"},{"key":"view_movement","label":"عرض حركة الصنف"},{"key":"dismiss","label":"تجاهل"}]'::jsonb
    FROM public.products p
    WHERE p.is_active AND p.deleted_at IS NULL AND p.stock > 0
      AND p.id NOT IN (SELECT product_id FROM sold)
    ORDER BY p.stock DESC
    LIMIT 25
    ON CONFLICT DO NOTHING
    RETURNING 1)
  SELECT COUNT(*)::int INTO v_stagnant FROM ins;

  -- قاعدة 3: الديون المتأخرة على العملاء (due_date < today)
  WITH agg AS (
    SELECT r.customer_code,
           MAX(r.customer_name) AS customer_name,
           SUM(r.amount) AS total_overdue,
           COUNT(*)::int AS invoices,
           MIN(r.due_date) AS oldest_due
    FROM public.ai_customer_receivables_snapshot r
    WHERE r.due_date IS NOT NULL AND r.due_date < CURRENT_DATE
      AND r.snapshot_date = (SELECT MAX(snapshot_date) FROM public.ai_customer_receivables_snapshot)
    GROUP BY r.customer_code
    HAVING SUM(r.amount) > 0
    ORDER BY SUM(r.amount) DESC
    LIMIT 20
  ), ins AS (
    INSERT INTO public.ai_action_cards(
      organization_id, card_key, origin, category, severity, title,
      entity_type, entity_id, entity_name, why, source_metrics, calculation,
      snapshot_id, confidence, expected_impact, actions)
    SELECT _org,
      'debt:' || a.customer_code,
      'rule', 'debt',
      CASE WHEN a.oldest_due < CURRENT_DATE - 90 THEN 'critical' ELSE 'high' END,
      'متابعة تحصيل ديون العميل ' || COALESCE(a.customer_name, a.customer_code),
      'customer', a.customer_code, a.customer_name,
      'يوجد ' || a.invoices || ' فاتورة متأخرة بإجمالي ' || ROUND(a.total_overdue) || ' وأقدم استحقاق بتاريخ ' || a.oldest_due || '.',
      jsonb_build_object('total_overdue', a.total_overdue, 'invoices', a.invoices, 'oldest_due', a.oldest_due),
      'rule: SUM(amount) WHERE due_date < CURRENT_DATE (latest snapshot)',
      v_snapshot, 1.0,
      'تحسين السيولة النقدية وتقليل مخاطر الديون المعدومة.',
      '[{"key":"open_finance","label":"فتح مركز البيانات المالية"},{"key":"dismiss","label":"تجاهل"}]'::jsonb
    FROM agg a
    ON CONFLICT DO NOTHING
    RETURNING 1)
  SELECT COUNT(*)::int INTO v_debt FROM ins;

  -- تنبيهات محرك القواعد (بدون أي تفسير من النموذج)
  IF v_stock > 0 THEN
    INSERT INTO public.ai_alerts(type, severity, title, body, meta)
    VALUES ('rule_stock', 'high', 'أصناف بلغت حد إعادة الطلب',
            v_stock || ' صنف يحتاج أمر شراء.', jsonb_build_object('count', v_stock, 'snapshot', v_snapshot));
  END IF;
  IF v_debt > 0 THEN
    INSERT INTO public.ai_alerts(type, severity, title, body, meta)
    VALUES ('rule_debt', 'high', 'ديون عملاء متأخرة',
            v_debt || ' عميل لديه فواتير متأخرة.', jsonb_build_object('count', v_debt, 'snapshot', v_snapshot));
  END IF;

  RETURN QUERY
    SELECT 'stock'::text, v_stock
    UNION ALL SELECT 'stagnant', v_stagnant
    UNION ALL SELECT 'debt', v_debt;
END; $$;
REVOKE ALL ON FUNCTION public.run_ai_rule_engine(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.run_ai_rule_engine(text) TO authenticated, service_role;