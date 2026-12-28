-- =========================================================
-- Phase 6 — Organization Isolation (server-derived org id)
-- =========================================================

-- 1) Server-side source of truth for a user's organization
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS organization_id text NOT NULL DEFAULT 'default';

CREATE OR REPLACE FUNCTION public.current_org_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT p.organization_id FROM public.profiles p WHERE p.id = auth.uid()),
    'default'
  )
$$;

REVOKE ALL ON FUNCTION public.current_org_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_org_id() TO anon, authenticated, service_role;

-- profiles.organization_id must never be client-controlled
CREATE OR REPLACE FUNCTION public.guard_profile_org()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.organization_id := COALESCE(
      (SELECT p.organization_id FROM public.profiles p WHERE p.id = auth.uid()),
      'default');
  ELSIF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    RAISE EXCEPTION 'ORG_ISOLATION_VIOLATION: تغيير مؤسسة الحساب غير مسموح.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_org ON public.profiles;
CREATE TRIGGER trg_guard_profile_org
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_org();

-- 2) Generic guard: server derives org on insert, rejects spoofing / switching
CREATE OR REPLACE FUNCTION public.force_org_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org text := public.current_org_id();
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.organization_id IS NOT NULL AND NEW.organization_id <> v_org THEN
      RAISE EXCEPTION 'ORG_ISOLATION_VIOLATION: لا يمكن إسناد السجل إلى مؤسسة أخرى.'
        USING ERRCODE = '42501';
    END IF;
    NEW.organization_id := v_org;
  ELSE
    IF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
      RAISE EXCEPTION 'ORG_ISOLATION_VIOLATION: نقل السجل بين المؤسسات غير مسموح.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 3) Apply column + default + guard trigger + RESTRICTIVE isolation policy
DO $do$
DECLARE
  t text;
  tables text[] := ARRAY[
    -- operational
    'products','product_prices','categories','pricing_rules','offer_items',
    'orders','order_items','order_status_history','notifications',
    -- import / uploads
    'import_jobs','import_job_rows','import_snapshots','import_field_mappings',
    'import_upload_sessions','import_locks',
    -- events / queues
    'outbox_events','outbox_consumptions',
    -- ai (some already carry organization_id)
    'ai_action_cards','ai_quotas','ai_usage_ledger','ai_alerts','ai_tasks',
    'ai_assistant_messages','ai_sync_batches','ai_sales_snapshot','ai_stock_snapshot',
    'ai_products_snapshot','ai_customers_snapshot','ai_purchases_snapshot',
    'ai_stock_movements_snapshot','ai_cashiers_snapshot',
    'ai_customer_receivables_snapshot','ai_supplier_obligations_snapshot',
    -- logs / snapshots / finance
    'audit_logs','error_logs','system_restore_points','stock_sync_snapshots',
    'financial_data_files','price_change_log','login_history'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    IF to_regclass('public.' || t) IS NULL THEN CONTINUE; END IF;

    EXECUTE format(
      'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS organization_id text NOT NULL DEFAULT public.current_org_id()', t);

    EXECUTE format(
      'ALTER TABLE public.%I ALTER COLUMN organization_id SET DEFAULT public.current_org_id()', t);

    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (organization_id)', 'idx_' || t || '_org', t);

    EXECUTE format('DROP TRIGGER IF EXISTS trg_force_org_id ON public.%I', t);
    EXECUTE format(
      'CREATE TRIGGER trg_force_org_id BEFORE INSERT OR UPDATE ON public.%I
         FOR EACH ROW EXECUTE FUNCTION public.force_org_id()', t);

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS org_isolation ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY org_isolation ON public.%I AS RESTRICTIVE TO public
         USING (organization_id = public.current_org_id())
         WITH CHECK (organization_id = public.current_org_id())', t);
  END LOOP;
END
$do$;

-- 4) AI RPCs must ignore any client-supplied organization and derive it server-side
CREATE OR REPLACE FUNCTION public.ai_quota_status(_org text DEFAULT 'default')
RETURNS TABLE (
  organization_id text, daily_cost numeric, daily_limit numeric, daily_pct numeric,
  monthly_cost numeric, monthly_limit numeric, monthly_pct numeric,
  per_request_token_limit integer, blocked boolean, requests_today integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  -- _org القادم من العميل يُتجاهل عمداً؛ المؤسسة تُشتق من الجلسة.
  WITH o AS (SELECT public.current_org_id() AS org), q AS (
    SELECT * FROM public.ai_quotas, o WHERE ai_quotas.organization_id = o.org
  ), d AS (
    SELECT COALESCE(SUM(estimated_cost),0) AS cost, COUNT(*)::int AS n
    FROM public.ai_usage_ledger, o
    WHERE ai_usage_ledger.organization_id = o.org AND created_at >= date_trunc('day', now())
  ), m AS (
    SELECT COALESCE(SUM(estimated_cost),0) AS cost
    FROM public.ai_usage_ledger, o
    WHERE ai_usage_ledger.organization_id = o.org AND created_at >= date_trunc('month', now())
  )
  SELECT o.org,
         d.cost, q.daily_cost_limit,
         CASE WHEN q.daily_cost_limit > 0 THEN ROUND(100 * d.cost / q.daily_cost_limit, 2) ELSE 0 END,
         m.cost, q.monthly_cost_limit,
         CASE WHEN q.monthly_cost_limit > 0 THEN ROUND(100 * m.cost / q.monthly_cost_limit, 2) ELSE 0 END,
         q.per_request_token_limit,
         (q.enabled AND (d.cost >= q.daily_cost_limit OR m.cost >= q.monthly_cost_limit)),
         d.n
  FROM q, d, m, o;
$fn$;

-- الدوال الأخرى التي تستقبل _org: نحقن اشتقاق المؤسسة خادمياً في أول أسطر الجسم
-- بدل إعادة كتابتها، فتبقى المنطقية الحالية كما هي بلا تكرار.
DO $inject$
DECLARE
  fn text;
  def text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['ai_record_usage','run_ai_rule_engine'] LOOP
    SELECT pg_get_functiondef(p.oid) INTO def
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = fn
    LIMIT 1;
    IF def IS NULL OR position('_org := public.current_org_id();' in def) > 0 THEN
      CONTINUE;
    END IF;
    def := regexp_replace(def, 'BEGIN', 'BEGIN' || chr(10) || '  _org := public.current_org_id();', '');
    EXECUTE def;
  END LOOP;
END
$inject$;

-- 5) Internal isolation test harness (proves RLS, not just its presence)
CREATE OR REPLACE FUNCTION public.test_org_isolation()
RETURNS TABLE (check_name text, passed boolean, detail text)
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  v_other_user uuid := gen_random_uuid();
  v_probe_id uuid;
  v_cnt int;
  v_msg text;
BEGIN
  -- بذرة سجل يخص مؤسسة أخرى (بامتياز خدمي، خارج المسار العميل)
  INSERT INTO public.ai_action_cards
    (organization_id, card_key, origin, category, severity, title, why,
     source_metrics, calculation, confidence, expected_impact, actions, status, card_day)
  VALUES ('org_intruder','probe','rule','test','low','probe','probe',
          '{}'::jsonb,'probe',1,'probe','[]'::jsonb,'open', current_date)
  RETURNING id INTO v_probe_id;

  UPDATE public.ai_action_cards SET organization_id = 'org_intruder' WHERE id = v_probe_id;

  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_other_user, 'role','authenticated')::text, true);

  -- 1) قراءة سجل مؤسسة أخرى
  SELECT count(*) INTO v_cnt FROM public.ai_action_cards WHERE id = v_probe_id;
  RETURN QUERY SELECT 'read_other_org', v_cnt = 0, format('visible_rows=%s', v_cnt);

  -- 2) تعديل سجل مؤسسة أخرى
  UPDATE public.ai_action_cards SET title = 'hacked' WHERE id = v_probe_id;
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  RETURN QUERY SELECT 'update_other_org', v_cnt = 0, format('updated_rows=%s', v_cnt);

  -- 3) حذف سجل مؤسسة أخرى
  DELETE FROM public.ai_action_cards WHERE id = v_probe_id;
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  RETURN QUERY SELECT 'delete_other_org', v_cnt = 0, format('deleted_rows=%s', v_cnt);

  -- 4) تمرير organization_id مختلف من العميل
  BEGIN
    INSERT INTO public.ai_alerts (organization_id, type, severity, title)
    VALUES ('org_intruder','test','low','spoof');
    RETURN QUERY SELECT 'spoof_org_on_insert', false, 'insert accepted (BAD)';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
    RETURN QUERY SELECT 'spoof_org_on_insert', true, left(v_msg, 80);
  END;

  -- 5) org المشتق خادمياً لا يتأثر بادعاء العميل
  RETURN QUERY SELECT 'server_derived_org', public.current_org_id() = 'default',
                      public.current_org_id();

  RESET ROLE;
  DELETE FROM public.ai_action_cards WHERE id = v_probe_id;
  DELETE FROM public.ai_alerts WHERE organization_id = 'org_intruder';
END;
$$;

REVOKE ALL ON FUNCTION public.test_org_isolation() FROM PUBLIC, anon, authenticated;