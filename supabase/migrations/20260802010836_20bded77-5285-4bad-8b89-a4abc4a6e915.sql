-- ============================================================
-- Phase 1 / Migration 01 : Import engine permission unification
-- Rollback: see comment block at end of file.
-- ============================================================

-- 0) Backup of existing policy + function definitions (audit trail, no data change)
CREATE TABLE IF NOT EXISTS public.security_hardening_backups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phase text NOT NULL,
  kind text NOT NULL,
  object_name text NOT NULL,
  definition text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.security_hardening_backups TO authenticated;
GRANT ALL ON public.security_hardening_backups TO service_role;
ALTER TABLE public.security_hardening_backups ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS shb_read_system_admin ON public.security_hardening_backups;
CREATE POLICY shb_read_system_admin ON public.security_hardening_backups
  FOR SELECT TO authenticated USING (public.is_system_admin(auth.uid()));

INSERT INTO public.security_hardening_backups (phase, kind, object_name, definition)
SELECT 'phase-01', 'policy', schemaname||'.'||tablename||'.'||policyname,
       'CMD='||cmd||' ROLES='||roles::text||' USING='||COALESCE(qual,'-')||' CHECK='||COALESCE(with_check,'-')
FROM pg_policies
WHERE schemaname='public'
  AND tablename IN ('import_jobs','import_job_rows','import_locks','import_snapshots');

-- 1) Unified import authority function (single source of enforcement)
CREATE OR REPLACE FUNCTION public.can_run_import(_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _uid AND role IN ('admin','system_admin')
  )
$$;
REVOKE ALL ON FUNCTION public.can_run_import(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_run_import(uuid) TO authenticated, service_role;

-- 2) import_jobs
DROP POLICY IF EXISTS admins_write_import_jobs ON public.import_jobs;
DROP POLICY IF EXISTS admins_update_import_jobs ON public.import_jobs;
DROP POLICY IF EXISTS admins_read_import_jobs ON public.import_jobs;

CREATE POLICY import_jobs_read_staff ON public.import_jobs
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY import_jobs_insert_importer ON public.import_jobs
  FOR INSERT TO authenticated WITH CHECK (public.can_run_import(auth.uid()));
CREATE POLICY import_jobs_update_importer ON public.import_jobs
  FOR UPDATE TO authenticated
  USING (public.can_run_import(auth.uid()))
  WITH CHECK (public.can_run_import(auth.uid()));

-- 3) import_job_rows
DROP POLICY IF EXISTS admins_insert_import_job_rows ON public.import_job_rows;
DROP POLICY IF EXISTS admins_read_import_job_rows ON public.import_job_rows;

CREATE POLICY import_job_rows_read_staff ON public.import_job_rows
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY import_job_rows_insert_importer ON public.import_job_rows
  FOR INSERT TO authenticated WITH CHECK (public.can_run_import(auth.uid()));

-- 4) import_locks
DROP POLICY IF EXISTS admins_manage_import_locks ON public.import_locks;

CREATE POLICY import_locks_read_staff ON public.import_locks
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY import_locks_write_importer ON public.import_locks
  FOR INSERT TO authenticated WITH CHECK (public.can_run_import(auth.uid()));
CREATE POLICY import_locks_update_importer ON public.import_locks
  FOR UPDATE TO authenticated
  USING (public.can_run_import(auth.uid()))
  WITH CHECK (public.can_run_import(auth.uid()));
CREATE POLICY import_locks_delete_importer ON public.import_locks
  FOR DELETE TO authenticated USING (public.can_run_import(auth.uid()));

-- 5) import_snapshots (already admin-only; normalize onto can_run_import)
DROP POLICY IF EXISTS admins_write_import_snapshots ON public.import_snapshots;
DROP POLICY IF EXISTS admins_read_import_snapshots ON public.import_snapshots;

CREATE POLICY import_snapshots_read_importer ON public.import_snapshots
  FOR SELECT TO authenticated USING (public.can_run_import(auth.uid()));
CREATE POLICY import_snapshots_insert_importer ON public.import_snapshots
  FOR INSERT TO authenticated WITH CHECK (public.can_run_import(auth.uid()));

-- 6) Harden import RPCs: internal authority check + no anon execute
CREATE OR REPLACE FUNCTION public.import_acquire_lock(_table text, _job uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE _existing UUID;
BEGIN
  IF NOT public.can_run_import(auth.uid()) THEN RAISE EXCEPTION 'unauthorized_import'; END IF;
  SELECT job_id INTO _existing FROM public.import_locks WHERE table_name = _table;
  IF _existing IS NULL THEN
    INSERT INTO public.import_locks(table_name, job_id, locked_by)
    VALUES (_table, _job, auth.uid())
    ON CONFLICT (table_name) DO NOTHING;
    SELECT job_id INTO _existing FROM public.import_locks WHERE table_name = _table;
    RETURN _existing = _job;
  END IF;
  RETURN _existing = _job;
END; $$;

CREATE OR REPLACE FUNCTION public.import_release_lock(_table text, _job uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.can_run_import(auth.uid()) THEN RAISE EXCEPTION 'unauthorized_import'; END IF;
  DELETE FROM public.import_locks WHERE table_name = _table AND job_id = _job;
END; $$;

CREATE OR REPLACE FUNCTION public.import_job_finalize(_job uuid, _status text, _stats jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.can_run_import(auth.uid()) THEN RAISE EXCEPTION 'unauthorized_import'; END IF;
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
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, meta)
  VALUES (auth.uid(), 'import_' || _status, 'import_job', _job::text, _stats);
END; $$;

-- import_upsert_chunk: same body, plus authority gate + tighter search_path
CREATE OR REPLACE FUNCTION public.import_upsert_chunk(_table text, _rows jsonb, _on_conflict text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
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
  IF auth.uid() IS NOT NULL AND NOT public.can_run_import(auth.uid()) THEN
    RAISE EXCEPTION 'unauthorized_import';
  END IF;

  IF NOT (_table = ANY(_allowed)) THEN
    RAISE EXCEPTION 'import_upsert_chunk: table % not allowed', _table;
  END IF;

  SELECT array_agg(key) INTO _cols
  FROM jsonb_object_keys((_rows->0)) AS key;

  IF _cols IS NULL OR array_length(_cols,1) = 0 THEN
    RETURN jsonb_build_object('inserted',0,'updated',0);
  END IF;

  _key_cols := string_to_array(_on_conflict, ',');
  SELECT array_agg(c) INTO _nonkey_cols
  FROM unnest(_cols) c WHERE NOT (c = ANY(_key_cols));

  FOREACH _col IN ARRAY _cols LOOP
    _select_list := _select_list || format('(x.value->>%L)::text AS %I,', _col, _col);
    _insert_list := _insert_list || format('%I,', _col);
  END LOOP;
  _select_list := rtrim(_select_list, ',');
  _insert_list := rtrim(_insert_list, ',');

  IF _nonkey_cols IS NOT NULL THEN
    FOREACH _col IN ARRAY _nonkey_cols LOOP
      _update_list := _update_list || format('%I = COALESCE(EXCLUDED.%I, %I.%I),', _col, _col, _table, _col);
    END LOOP;
    _update_list := rtrim(_update_list, ',');
  END IF;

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
END; $function$;

REVOKE ALL ON FUNCTION public.import_upsert_chunk(text, jsonb, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.import_acquire_lock(text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.import_release_lock(text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.import_job_finalize(uuid, text, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_import(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_upsert_chunk(text, jsonb, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.import_acquire_lock(text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.import_release_lock(text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.import_job_finalize(uuid, text, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_import(uuid, text) TO authenticated, service_role;

-- ============================================================
-- ROLLBACK (manual):
--   DROP POLICY import_jobs_read_staff ON public.import_jobs; ... (all new policies)
--   Recreate original policies from public.security_hardening_backups (phase-01).
--   DROP FUNCTION public.can_run_import(uuid);
--   Restore prior function bodies (no signature changed).
-- ============================================================