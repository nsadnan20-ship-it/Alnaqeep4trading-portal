
-- =========================================================================
-- Unified Import Engine v2 — permanent job log, locks, snapshots, RPCs
-- =========================================================================

-- 1) import_jobs
CREATE TABLE public.import_jobs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  source TEXT NOT NULL DEFAULT 'ui',           -- ui | onyx_api | ai_tool | ...
  table_name TEXT NOT NULL,
  file_name TEXT,
  file_size BIGINT,
  file_hash TEXT,
  status TEXT NOT NULL DEFAULT 'queued',       -- queued|running|completed|failed|cancelled
  mode TEXT NOT NULL DEFAULT 'apply',          -- apply | dry_run
  strict BOOLEAN NOT NULL DEFAULT false,
  delete_missing BOOLEAN NOT NULL DEFAULT false,
  chunk_size INT NOT NULL DEFAULT 500,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  duration_ms INT,
  rows_read INT NOT NULL DEFAULT 0,
  rows_inserted INT NOT NULL DEFAULT 0,
  rows_updated INT NOT NULL DEFAULT 0,
  rows_skipped INT NOT NULL DEFAULT 0,
  rows_duplicated INT NOT NULL DEFAULT 0,
  rows_failed INT NOT NULL DEFAULT 0,
  resume_cursor INT NOT NULL DEFAULT 0,
  cancelled_at TIMESTAMPTZ,
  error_summary TEXT,
  meta JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_import_jobs_user ON public.import_jobs(user_id);
CREATE INDEX idx_import_jobs_table ON public.import_jobs(table_name);
CREATE INDEX idx_import_jobs_status ON public.import_jobs(status);
CREATE INDEX idx_import_jobs_created ON public.import_jobs(created_at DESC);

GRANT SELECT, INSERT, UPDATE ON public.import_jobs TO authenticated;
GRANT ALL ON public.import_jobs TO service_role;
ALTER TABLE public.import_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins_read_import_jobs" ON public.import_jobs
  FOR SELECT TO authenticated USING (public.is_admin_any(auth.uid()) OR public.is_staff(auth.uid()));
CREATE POLICY "admins_write_import_jobs" ON public.import_jobs
  FOR INSERT TO authenticated WITH CHECK (public.is_admin_any(auth.uid()) OR public.is_staff(auth.uid()));
CREATE POLICY "admins_update_import_jobs" ON public.import_jobs
  FOR UPDATE TO authenticated
  USING (public.is_admin_any(auth.uid()) OR public.is_staff(auth.uid()))
  WITH CHECK (public.is_admin_any(auth.uid()) OR public.is_staff(auth.uid()));

CREATE TRIGGER trg_import_jobs_updated
  BEFORE UPDATE ON public.import_jobs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 2) import_job_rows (rejected/failed row details)
CREATE TABLE public.import_job_rows (
  id BIGSERIAL PRIMARY KEY,
  job_id UUID NOT NULL REFERENCES public.import_jobs(id) ON DELETE CASCADE,
  row_index INT NOT NULL,
  kind TEXT NOT NULL,     -- rejected | failed | duplicated
  reason TEXT NOT NULL,
  raw JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_import_job_rows_job ON public.import_job_rows(job_id);

GRANT SELECT, INSERT ON public.import_job_rows TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.import_job_rows_id_seq TO authenticated;
GRANT ALL ON public.import_job_rows TO service_role;
GRANT ALL ON SEQUENCE public.import_job_rows_id_seq TO service_role;
ALTER TABLE public.import_job_rows ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins_read_import_job_rows" ON public.import_job_rows
  FOR SELECT TO authenticated USING (public.is_admin_any(auth.uid()) OR public.is_staff(auth.uid()));
CREATE POLICY "admins_insert_import_job_rows" ON public.import_job_rows
  FOR INSERT TO authenticated WITH CHECK (public.is_admin_any(auth.uid()) OR public.is_staff(auth.uid()));

-- 3) import_locks (one row per table)
CREATE TABLE public.import_locks (
  table_name TEXT PRIMARY KEY,
  job_id UUID NOT NULL REFERENCES public.import_jobs(id) ON DELETE CASCADE,
  locked_by UUID,
  locked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.import_locks TO authenticated;
GRANT ALL ON public.import_locks TO service_role;
ALTER TABLE public.import_locks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins_manage_import_locks" ON public.import_locks
  FOR ALL TO authenticated
  USING (public.is_admin_any(auth.uid()) OR public.is_staff(auth.uid()))
  WITH CHECK (public.is_admin_any(auth.uid()) OR public.is_staff(auth.uid()));

-- 4) import_snapshots (optional rollback data before large imports)
CREATE TABLE public.import_snapshots (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  job_id UUID NOT NULL REFERENCES public.import_jobs(id) ON DELETE CASCADE,
  table_name TEXT NOT NULL,
  rows_backed_up INT NOT NULL DEFAULT 0,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_import_snapshots_job ON public.import_snapshots(job_id);

GRANT SELECT, INSERT ON public.import_snapshots TO authenticated;
GRANT ALL ON public.import_snapshots TO service_role;
ALTER TABLE public.import_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins_read_import_snapshots" ON public.import_snapshots
  FOR SELECT TO authenticated USING (public.is_admin_any(auth.uid()));
CREATE POLICY "admins_write_import_snapshots" ON public.import_snapshots
  FOR INSERT TO authenticated WITH CHECK (public.is_admin_any(auth.uid()));

-- =========================================================================
-- RPCs
-- =========================================================================

-- Lock acquire (idempotent, returns true if acquired or already held by same job)
CREATE OR REPLACE FUNCTION public.import_acquire_lock(_table TEXT, _job UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _existing UUID;
BEGIN
  SELECT job_id INTO _existing FROM public.import_locks WHERE table_name = _table;
  IF _existing IS NULL THEN
    INSERT INTO public.import_locks(table_name, job_id, locked_by)
    VALUES (_table, _job, auth.uid())
    ON CONFLICT (table_name) DO NOTHING;
    -- Re-check (race)
    SELECT job_id INTO _existing FROM public.import_locks WHERE table_name = _table;
    RETURN _existing = _job;
  END IF;
  RETURN _existing = _job;
END; $$;

CREATE OR REPLACE FUNCTION public.import_release_lock(_table TEXT, _job UUID)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.import_locks WHERE table_name = _table AND job_id = _job;
$$;

-- Atomic chunk upsert with partial-update semantics:
--   INSERT ... ON CONFLICT (<keys>) DO UPDATE SET col = COALESCE(EXCLUDED.col, target.col)
-- for every non-key column present in the first row. NULL in EXCLUDED means
-- "field not present in file" so the existing value is preserved.
-- Returns { inserted, updated } counts.
CREATE OR REPLACE FUNCTION public.import_upsert_chunk(
  _table TEXT,
  _rows JSONB,
  _on_conflict TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _cols TEXT[];
  _key_cols TEXT[];
  _nonkey_cols TEXT[];
  _col TEXT;
  _sql TEXT;
  _select_list TEXT := '';
  _insert_list TEXT := '';
  _update_list TEXT := '';
  _inserted INT := 0;
  _updated INT := 0;
  _allowed TEXT[] := ARRAY[
    'ai_products_snapshot','ai_customers_snapshot','ai_stock_snapshot',
    'ai_sales_snapshot','ai_purchases_snapshot','ai_stock_movements_snapshot',
    'ai_supplier_obligations_snapshot','ai_customer_receivables_snapshot',
    'ai_cashiers_snapshot','products','categories','product_prices'
  ];
BEGIN
  IF NOT (_table = ANY(_allowed)) THEN
    RAISE EXCEPTION 'import_upsert_chunk: table % not allowed', _table;
  END IF;

  -- Extract column list from first row
  SELECT array_agg(key) INTO _cols
  FROM jsonb_object_keys((_rows->0)) AS key;

  IF _cols IS NULL OR array_length(_cols,1) = 0 THEN
    RETURN jsonb_build_object('inserted',0,'updated',0);
  END IF;

  _key_cols := string_to_array(_on_conflict, ',');
  SELECT array_agg(c) INTO _nonkey_cols
  FROM unnest(_cols) c WHERE NOT (c = ANY(_key_cols));

  -- Build SELECT list with typed casts by querying information_schema
  FOREACH _col IN ARRAY _cols LOOP
    _select_list := _select_list || format(
      '(x.value->>%L)::text AS %I,', _col, _col
    );
    _insert_list := _insert_list || format('%I,', _col);
  END LOOP;
  _select_list := rtrim(_select_list, ',');
  _insert_list := rtrim(_insert_list, ',');

  IF _nonkey_cols IS NOT NULL THEN
    FOREACH _col IN ARRAY _nonkey_cols LOOP
      _update_list := _update_list || format(
        '%I = COALESCE(EXCLUDED.%I, %I.%I),', _col, _col, _table, _col
      );
    END LOOP;
    _update_list := rtrim(_update_list, ',');
  END IF;

  -- Use a staging CTE and cast columns to their actual types via json_populate_recordset
  _sql := format($f$
    WITH src AS (
      SELECT * FROM jsonb_populate_recordset(NULL::public.%I, %L::jsonb)
    ),
    ins AS (
      INSERT INTO public.%I (%s)
      SELECT %s FROM src
      ON CONFLICT (%s) DO UPDATE SET %s
      RETURNING (xmax = 0) AS inserted
    )
    SELECT
      COALESCE(SUM(CASE WHEN inserted THEN 1 ELSE 0 END),0)::int,
      COALESCE(SUM(CASE WHEN inserted THEN 0 ELSE 1 END),0)::int
    FROM ins
  $f$,
    _table, _rows::text,
    _table, _insert_list,
    _insert_list,
    _on_conflict,
    COALESCE(NULLIF(_update_list, ''), format('%I = EXCLUDED.%I', _key_cols[1], _key_cols[1]))
  );

  EXECUTE _sql INTO _inserted, _updated;
  RETURN jsonb_build_object('inserted', _inserted, 'updated', _updated);
END; $$;

-- Finalize job atomically
CREATE OR REPLACE FUNCTION public.import_job_finalize(
  _job UUID, _status TEXT, _stats JSONB
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.import_jobs SET
    status = _status,
    finished_at = now(),
    duration_ms = COALESCE((_stats->>'duration_ms')::int, duration_ms),
    rows_read = COALESCE((_stats->>'rows_read')::int, rows_read),
    rows_inserted = COALESCE((_stats->>'rows_inserted')::int, rows_inserted),
    rows_updated = COALESCE((_stats->>'rows_updated')::int, rows_updated),
    rows_skipped = COALESCE((_stats->>'rows_skipped')::int, rows_skipped),
    rows_duplicated = COALESCE((_stats->>'rows_duplicated')::int, rows_duplicated),
    rows_failed = COALESCE((_stats->>'rows_failed')::int, rows_failed),
    resume_cursor = COALESCE((_stats->>'resume_cursor')::int, resume_cursor),
    error_summary = COALESCE(_stats->>'error_summary', error_summary)
  WHERE id = _job;
  -- Best-effort audit
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, meta)
  VALUES (auth.uid(), 'import_' || _status, 'import_job', _job::text, _stats);
END; $$;

-- Import permission check per table (role-based)
CREATE OR REPLACE FUNCTION public.can_import(_uid UUID, _table TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_admin_any(_uid) THEN RETURN true; END IF;
  -- Warehouse: stock-related only
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_uid AND role='warehouse')
     AND _table IN ('ai_stock_snapshot','ai_stock_movements_snapshot') THEN
    RETURN true;
  END IF;
  -- Accountant: financial tables
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_uid AND role='accountant')
     AND _table IN ('ai_supplier_obligations_snapshot','ai_customer_receivables_snapshot',
                    'ai_cashiers_snapshot','ai_sales_snapshot','ai_purchases_snapshot') THEN
    RETURN true;
  END IF;
  -- Manager: catalog
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_uid AND role='manager')
     AND _table IN ('products','categories','product_prices','ai_products_snapshot') THEN
    RETURN true;
  END IF;
  RETURN false;
END; $$;

GRANT EXECUTE ON FUNCTION public.import_acquire_lock(TEXT,UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.import_release_lock(TEXT,UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.import_upsert_chunk(TEXT,JSONB,TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.import_job_finalize(UUID,TEXT,JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_import(UUID,TEXT) TO authenticated;
