-- =========================================================
-- 1) Onyx Pro isolated analytical sandbox
-- =========================================================
CREATE TABLE public.onyx_datasets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id text NOT NULL DEFAULT current_org_id(),
  name text NOT NULL,
  source_label text NOT NULL DEFAULT 'onyx_pro_file',
  file_name text,
  kind text NOT NULL DEFAULT 'mixed',
  row_count integer NOT NULL DEFAULT 0,
  notes text,
  analyzed_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.onyx_datasets TO authenticated;
GRANT ALL ON public.onyx_datasets TO service_role;
ALTER TABLE public.onyx_datasets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "onyx_datasets_admin_all" ON public.onyx_datasets FOR ALL TO authenticated
  USING (public.is_admin_any(auth.uid())) WITH CHECK (public.is_admin_any(auth.uid()));
CREATE POLICY "org_isolation" ON public.onyx_datasets AS RESTRICTIVE
  USING (organization_id = current_org_id()) WITH CHECK (organization_id = current_org_id());
CREATE TRIGGER trg_force_org_id BEFORE INSERT OR UPDATE ON public.onyx_datasets
  FOR EACH ROW EXECUTE FUNCTION public.force_org_id();
CREATE TRIGGER trg_onyx_datasets_updated BEFORE UPDATE ON public.onyx_datasets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.onyx_dataset_rows (
  id bigserial PRIMARY KEY,
  dataset_id uuid NOT NULL REFERENCES public.onyx_datasets(id) ON DELETE CASCADE,
  organization_id text NOT NULL DEFAULT current_org_id(),
  kind text NOT NULL,
  sku text,
  name text,
  category text,
  warehouse text,
  customer text,
  supplier text,
  quantity numeric,
  price numeric,
  cost numeric,
  amount numeric,
  doc_date date,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_onyx_rows_dataset ON public.onyx_dataset_rows(dataset_id, kind);
CREATE INDEX idx_onyx_rows_sku ON public.onyx_dataset_rows(dataset_id, sku);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.onyx_dataset_rows TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.onyx_dataset_rows_id_seq TO authenticated;
GRANT ALL ON public.onyx_dataset_rows TO service_role;
GRANT ALL ON SEQUENCE public.onyx_dataset_rows_id_seq TO service_role;
ALTER TABLE public.onyx_dataset_rows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "onyx_rows_admin_all" ON public.onyx_dataset_rows FOR ALL TO authenticated
  USING (public.is_admin_any(auth.uid())) WITH CHECK (public.is_admin_any(auth.uid()));
CREATE POLICY "org_isolation" ON public.onyx_dataset_rows AS RESTRICTIVE
  USING (organization_id = current_org_id()) WITH CHECK (organization_id = current_org_id());
CREATE TRIGGER trg_force_org_id BEFORE INSERT OR UPDATE ON public.onyx_dataset_rows
  FOR EACH ROW EXECUTE FUNCTION public.force_org_id();

-- =========================================================
-- 2) Reconciliation audit log
-- =========================================================
CREATE TABLE public.onyx_reconcile_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id text NOT NULL DEFAULT current_org_id(),
  dataset_id uuid REFERENCES public.onyx_datasets(id) ON DELETE SET NULL,
  source_label text NOT NULL DEFAULT 'onyx_pro_file',
  mode text NOT NULL DEFAULT 'preview',
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  snapshot_id uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.onyx_reconcile_runs TO authenticated;
GRANT ALL ON public.onyx_reconcile_runs TO service_role;
ALTER TABLE public.onyx_reconcile_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "onyx_runs_admin_read" ON public.onyx_reconcile_runs FOR SELECT TO authenticated
  USING (public.is_admin_any(auth.uid()));
CREATE POLICY "onyx_runs_admin_write" ON public.onyx_reconcile_runs FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_any(auth.uid()));
CREATE POLICY "org_isolation" ON public.onyx_reconcile_runs AS RESTRICTIVE
  USING (organization_id = current_org_id()) WITH CHECK (organization_id = current_org_id());
CREATE TRIGGER trg_force_org_id BEFORE INSERT OR UPDATE ON public.onyx_reconcile_runs
  FOR EACH ROW EXECUTE FUNCTION public.force_org_id();

-- =========================================================
-- 3) Reconciliation functions (Onyx dataset  <->  live products)
-- =========================================================
CREATE OR REPLACE FUNCTION public.onyx_reconcile_preview(_dataset_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  _uid uuid := auth.uid();
  _res jsonb;
BEGIN
  IF NOT public.is_admin_any(_uid) THEN RAISE EXCEPTION 'unauthorized'; END IF;

  WITH src AS (
    SELECT NULLIF(TRIM(sku), '') AS sku,
           SUM(COALESCE(quantity, 0)) AS qty,
           MAX(COALESCE(price, cost, 0)) AS unit_value
    FROM public.onyx_dataset_rows
    WHERE dataset_id = _dataset_id AND kind IN ('stock', 'products')
    GROUP BY 1
  ),
  cand AS (
    SELECT s.sku, s.qty, s.unit_value, p.id AS product_id, p.name AS p_name,
           COALESCE(p.stock, 0) AS p_stock
    FROM src s
    LEFT JOIN public.products p
      ON p.deleted_at IS NULL
     AND ((p.sku IS NOT NULL AND TRIM(p.sku) = s.sku) OR (p.barcode IS NOT NULL AND TRIM(p.barcode) = s.sku))
    WHERE s.sku IS NOT NULL
  ),
  cnt AS (SELECT sku, COUNT(product_id) AS n FROM cand GROUP BY 1),
  j AS (SELECT c.*, cnt.n FROM cand c JOIN cnt ON cnt.sku = c.sku)
  SELECT jsonb_build_object(
    'dataset_id', _dataset_id,
    'total_records', (SELECT COUNT(*) FROM src),
    'matched', COUNT(*) FILTER (WHERE product_id IS NOT NULL AND n = 1),
    'unchanged', COUNT(*) FILTER (WHERE product_id IS NOT NULL AND n = 1 AND FLOOR(qty)::int = p_stock),
    'modified', COUNT(*) FILTER (WHERE product_id IS NOT NULL AND n = 1 AND FLOOR(qty)::int IS DISTINCT FROM p_stock),
    'new_records', COUNT(*) FILTER (WHERE product_id IS NULL),
    'ambiguous', (SELECT COUNT(DISTINCT sku) FROM j WHERE n > 1),
    'missing_in_file', (
      SELECT COUNT(*) FROM public.products p
      WHERE p.deleted_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM src s WHERE s.sku = TRIM(p.sku))
    ),
    'qty_diff_total', COALESCE(SUM(FLOOR(qty)::int - p_stock) FILTER (WHERE product_id IS NOT NULL AND n = 1), 0),
    'value_diff_total', COALESCE(SUM((FLOOR(qty)::int - p_stock) * COALESCE(unit_value, 0)) FILTER (WHERE product_id IS NOT NULL AND n = 1), 0),
    'diff_items', COALESCE((
      SELECT jsonb_agg(x) FROM (
        SELECT sku, p_name AS name, p_stock AS live_qty, FLOOR(qty)::int AS file_qty,
               FLOOR(qty)::int - p_stock AS diff,
               ROUND((FLOOR(qty)::int - p_stock) * COALESCE(unit_value, 0), 2) AS value_diff
        FROM j
        WHERE product_id IS NOT NULL AND n = 1 AND FLOOR(qty)::int IS DISTINCT FROM p_stock
        ORDER BY ABS(FLOOR(qty)::int - p_stock) DESC
        LIMIT 500
      ) x), '[]'::jsonb),
    'errors', COALESCE((
      SELECT jsonb_agg(y) FROM (
        SELECT DISTINCT sku, n AS matches, 'sku_ambiguous' AS error FROM j WHERE n > 1 LIMIT 200
      ) y), '[]'::jsonb)
  ) INTO _res
  FROM j;

  RETURN COALESCE(_res, '{}'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.onyx_reconcile_apply(_dataset_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  _uid uuid := auth.uid();
  _summary jsonb;
  _changes jsonb;
  _snap uuid;
  _updated int := 0;
  _run uuid;
BEGIN
  IF NOT public.is_admin_any(_uid) THEN RAISE EXCEPTION 'unauthorized'; END IF;

  _summary := public.onyx_reconcile_preview(_dataset_id);

  WITH src AS (
    SELECT NULLIF(TRIM(sku), '') AS sku, SUM(COALESCE(quantity, 0)) AS qty
    FROM public.onyx_dataset_rows
    WHERE dataset_id = _dataset_id AND kind IN ('stock', 'products')
    GROUP BY 1
  ),
  cand AS (
    SELECT s.sku, s.qty, p.id AS product_id, p.name AS p_name, COALESCE(p.stock, 0) AS p_stock
    FROM src s
    JOIN public.products p
      ON p.deleted_at IS NULL
     AND ((p.sku IS NOT NULL AND TRIM(p.sku) = s.sku) OR (p.barcode IS NOT NULL AND TRIM(p.barcode) = s.sku))
    WHERE s.sku IS NOT NULL
  ),
  cnt AS (SELECT sku, COUNT(*) AS n FROM cand GROUP BY 1)
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'product_id', c.product_id, 'sku', c.sku, 'name', c.p_name,
    'old', c.p_stock, 'new', FLOOR(c.qty)::int)), '[]'::jsonb)
  INTO _changes
  FROM cand c JOIN cnt ON cnt.sku = c.sku
  WHERE cnt.n = 1 AND FLOOR(c.qty)::int IS DISTINCT FROM c.p_stock;

  INSERT INTO public.stock_sync_snapshots (created_by, summary, changes)
  VALUES (_uid, _summary, _changes)
  RETURNING id INTO _snap;

  UPDATE public.products p
  SET stock = (ch->>'new')::int, updated_at = now()
  FROM jsonb_array_elements(_changes) ch
  WHERE p.id = (ch->>'product_id')::uuid;
  GET DIAGNOSTICS _updated = ROW_COUNT;

  INSERT INTO public.onyx_reconcile_runs (dataset_id, mode, summary, snapshot_id, created_by)
  VALUES (_dataset_id, 'apply', _summary || jsonb_build_object('applied', _updated), _snap, _uid)
  RETURNING id INTO _run;

  RETURN _summary || jsonb_build_object('applied', _updated, 'snapshot_id', _snap, 'run_id', _run);
END;
$$;

-- =========================================================
-- 4) Server-side idempotency protocol
-- =========================================================
CREATE TABLE public.idempotency_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id text NOT NULL DEFAULT current_org_id(),
  idempotency_key text NOT NULL,
  request_hash text NOT NULL,
  operation_type text NOT NULL,
  response_reference text,
  status text NOT NULL DEFAULT 'in_progress',
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  CONSTRAINT idempotency_unique_op UNIQUE (organization_id, idempotency_key, operation_type)
);
CREATE INDEX idx_idempotency_expires ON public.idempotency_records(expires_at);

GRANT SELECT ON public.idempotency_records TO authenticated;
GRANT ALL ON public.idempotency_records TO service_role;
ALTER TABLE public.idempotency_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "idem_admin_read" ON public.idempotency_records FOR SELECT TO authenticated
  USING (public.is_admin_any(auth.uid()));
CREATE POLICY "org_isolation" ON public.idempotency_records AS RESTRICTIVE
  USING (organization_id = current_org_id()) WITH CHECK (organization_id = current_org_id());

CREATE OR REPLACE FUNCTION public.idempotency_begin(
  _key text, _hash text, _operation text, _ttl_minutes int DEFAULT 1440
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  _org text := current_org_id();
  _row public.idempotency_records%ROWTYPE;
BEGIN
  DELETE FROM public.idempotency_records
   WHERE organization_id = _org AND idempotency_key = _key
     AND operation_type = _operation AND expires_at <= now();

  SELECT * INTO _row FROM public.idempotency_records
   WHERE organization_id = _org AND idempotency_key = _key AND operation_type = _operation;

  IF FOUND THEN
    IF _row.request_hash IS DISTINCT FROM _hash THEN
      RETURN jsonb_build_object('state', 'conflict', 'status', _row.status);
    END IF;
    RETURN jsonb_build_object('state',
      CASE WHEN _row.status = 'completed' THEN 'replay' ELSE 'in_progress' END,
      'status', _row.status, 'response_reference', _row.response_reference);
  END IF;

  INSERT INTO public.idempotency_records
    (organization_id, idempotency_key, request_hash, operation_type, status, expires_at)
  VALUES (_org, _key, _hash, _operation, 'in_progress', now() + make_interval(mins => _ttl_minutes))
  ON CONFLICT (organization_id, idempotency_key, operation_type) DO NOTHING
  RETURNING * INTO _row;

  IF NOT FOUND THEN
    SELECT * INTO _row FROM public.idempotency_records
     WHERE organization_id = _org AND idempotency_key = _key AND operation_type = _operation;
    RETURN jsonb_build_object('state',
      CASE WHEN _row.status = 'completed' THEN 'replay' ELSE 'in_progress' END,
      'status', _row.status, 'response_reference', _row.response_reference);
  END IF;

  RETURN jsonb_build_object('state', 'new');
END;
$$;

CREATE OR REPLACE FUNCTION public.idempotency_complete(
  _key text, _operation text, _reference text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  UPDATE public.idempotency_records
     SET status = 'completed', response_reference = _reference
   WHERE organization_id = current_org_id()
     AND idempotency_key = _key AND operation_type = _operation;
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.idempotency_fail(_key text, _operation text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  DELETE FROM public.idempotency_records
   WHERE organization_id = current_org_id()
     AND idempotency_key = _key AND operation_type = _operation
     AND status <> 'completed';
  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.idempotency_begin(text, text, text, int) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.idempotency_complete(text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.idempotency_fail(text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.onyx_reconcile_preview(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.onyx_reconcile_apply(uuid) TO authenticated, service_role;