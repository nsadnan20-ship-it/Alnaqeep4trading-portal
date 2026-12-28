
-- Snapshot table for rollback
CREATE TABLE IF NOT EXISTS public.stock_sync_snapshots (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  rolled_back_at timestamptz,
  rolled_back_by uuid REFERENCES auth.users(id),
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  changes jsonb NOT NULL DEFAULT '[]'::jsonb -- [{product_id, sku, name, old, new}]
);

GRANT SELECT, INSERT, UPDATE ON public.stock_sync_snapshots TO authenticated;
GRANT ALL ON public.stock_sync_snapshots TO service_role;
ALTER TABLE public.stock_sync_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins_read_stock_sync_snapshots"
  ON public.stock_sync_snapshots FOR SELECT TO authenticated
  USING (public.is_admin_any(auth.uid()));

CREATE POLICY "admins_write_stock_sync_snapshots"
  ON public.stock_sync_snapshots FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_any(auth.uid()));

CREATE POLICY "admins_update_stock_sync_snapshots"
  ON public.stock_sync_snapshots FOR UPDATE TO authenticated
  USING (public.is_admin_any(auth.uid())) WITH CHECK (public.is_admin_any(auth.uid()));

DROP FUNCTION IF EXISTS public.preview_ai_stock_sync();
DROP FUNCTION IF EXISTS public.apply_ai_stock_sync();

-- Rewritten preview: excludes ambiguous matches
CREATE OR REPLACE FUNCTION public.preview_ai_stock_sync()
 RETURNS TABLE(ai_skus integer, matched integer, will_update integer, unchanged integer, unmatched integer, ambiguous integer, sample_unmatched jsonb, sample_ambiguous jsonb, sample_changes jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF NOT public.is_admin_any(_uid) THEN RAISE EXCEPTION 'unauthorized'; END IF;

  RETURN QUERY
  WITH src AS (SELECT * FROM public.ai_stock_latest_by_sku),
  candidates AS (
    SELECT s.sku AS ai_sku, s.total_qty, p.id AS product_id, p.sku AS p_sku,
           p.name AS p_name, p.stock AS p_stock
    FROM src s
    LEFT JOIN public.products p
      ON (p.deleted_at IS NULL)
     AND ((p.sku IS NOT NULL AND p.sku = s.sku)
       OR (p.barcode IS NOT NULL AND p.barcode = s.sku))
  ),
  counts AS (
    SELECT ai_sku, COUNT(product_id) AS match_count
    FROM candidates GROUP BY ai_sku
  ),
  joined AS (
    SELECT c.*, cn.match_count
    FROM candidates c JOIN counts cn ON cn.ai_sku = c.ai_sku
  ),
  unique_matches AS (
    SELECT * FROM joined WHERE product_id IS NOT NULL AND match_count = 1
  ),
  ambiguous_rows AS (
    SELECT ai_sku, total_qty, match_count FROM joined WHERE match_count > 1
    GROUP BY ai_sku, total_qty, match_count
  ),
  unmatched_rows AS (
    SELECT ai_sku, total_qty FROM joined WHERE product_id IS NULL
  )
  SELECT
    (SELECT COUNT(*) FROM src)::int,
    (SELECT COUNT(*) FROM unique_matches)::int,
    (SELECT COUNT(*) FROM unique_matches
       WHERE FLOOR(COALESCE(total_qty,0))::int IS DISTINCT FROM COALESCE(p_stock,0))::int,
    (SELECT COUNT(*) FROM unique_matches
       WHERE FLOOR(COALESCE(total_qty,0))::int = COALESCE(p_stock,0))::int,
    (SELECT COUNT(*) FROM unmatched_rows)::int,
    (SELECT COUNT(*) FROM ambiguous_rows)::int,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('sku', ai_sku, 'qty', total_qty))
              FROM (SELECT * FROM unmatched_rows LIMIT 100) u), '[]'::jsonb),
    COALESCE((SELECT jsonb_agg(jsonb_build_object('sku', ai_sku, 'qty', total_qty, 'products', match_count))
              FROM (SELECT * FROM ambiguous_rows LIMIT 100) a), '[]'::jsonb),
    COALESCE((SELECT jsonb_agg(jsonb_build_object(
                'sku', p_sku, 'name', p_name,
                'old', p_stock, 'new', FLOOR(COALESCE(total_qty,0))::int))
              FROM (SELECT * FROM unique_matches
                    WHERE FLOOR(COALESCE(total_qty,0))::int IS DISTINCT FROM COALESCE(p_stock,0)
                    LIMIT 100) c), '[]'::jsonb);
END; $function$;

-- Rewritten apply: excludes ambiguous, saves snapshot with full changes
CREATE OR REPLACE FUNCTION public.apply_ai_stock_sync()
 RETURNS TABLE(snapshot_id uuid, updated integer, unchanged integer, unmatched integer, ambiguous integer, matched integer, changes jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _snap_id uuid;
  _changes jsonb;
  _updated int := 0;
  _matched int := 0;
  _unchanged int := 0;
  _unmatched int := 0;
  _ambiguous int := 0;
BEGIN
  IF NOT public.is_admin_any(_uid) THEN RAISE EXCEPTION 'unauthorized'; END IF;

  -- Build change set (unique matches only, quantity differs)
  WITH src AS (SELECT * FROM public.ai_stock_latest_by_sku),
  candidates AS (
    SELECT s.sku AS ai_sku, s.total_qty, p.id AS product_id, p.sku AS p_sku,
           p.name AS p_name, p.stock AS p_stock
    FROM src s
    LEFT JOIN public.products p
      ON (p.deleted_at IS NULL)
     AND ((p.sku IS NOT NULL AND p.sku = s.sku) OR (p.barcode IS NOT NULL AND p.barcode = s.sku))
  ),
  counts AS (SELECT ai_sku, COUNT(product_id) AS match_count FROM candidates GROUP BY ai_sku),
  joined AS (SELECT c.*, cn.match_count FROM candidates c JOIN counts cn ON cn.ai_sku = c.ai_sku),
  to_update AS (
    SELECT product_id, p_sku, p_name, p_stock AS old_stock,
           FLOOR(COALESCE(total_qty,0))::int AS new_stock
    FROM joined
    WHERE product_id IS NOT NULL AND match_count = 1
      AND FLOOR(COALESCE(total_qty,0))::int IS DISTINCT FROM COALESCE(p_stock,0)
  )
  SELECT
    COALESCE(jsonb_agg(jsonb_build_object(
      'product_id', product_id, 'sku', p_sku, 'name', p_name,
      'old', old_stock, 'new', new_stock)), '[]'::jsonb)
  INTO _changes
  FROM to_update;

  -- Counts (all buckets)
  WITH src AS (SELECT * FROM public.ai_stock_latest_by_sku),
  candidates AS (
    SELECT s.sku AS ai_sku, s.total_qty, p.id AS product_id, p.stock AS p_stock
    FROM src s
    LEFT JOIN public.products p
      ON (p.deleted_at IS NULL)
     AND ((p.sku IS NOT NULL AND p.sku = s.sku) OR (p.barcode IS NOT NULL AND p.barcode = s.sku))
  ),
  counts AS (SELECT ai_sku, COUNT(product_id) AS match_count FROM candidates GROUP BY ai_sku),
  joined AS (SELECT c.*, cn.match_count FROM candidates c JOIN counts cn ON cn.ai_sku = c.ai_sku)
  SELECT
    COUNT(*) FILTER (WHERE product_id IS NOT NULL AND match_count = 1
                      AND FLOOR(COALESCE(total_qty,0))::int IS DISTINCT FROM COALESCE(p_stock,0))::int,
    COUNT(*) FILTER (WHERE product_id IS NOT NULL AND match_count = 1)::int,
    COUNT(*) FILTER (WHERE product_id IS NOT NULL AND match_count = 1
                      AND FLOOR(COALESCE(total_qty,0))::int = COALESCE(p_stock,0))::int,
    COUNT(*) FILTER (WHERE product_id IS NULL)::int,
    (SELECT COUNT(DISTINCT ai_sku) FROM joined WHERE match_count > 1)::int
  INTO _updated, _matched, _unchanged, _unmatched, _ambiguous
  FROM joined;

  -- Insert snapshot BEFORE applying
  INSERT INTO public.stock_sync_snapshots (created_by, summary, changes)
  VALUES (_uid,
    jsonb_build_object('updated', _updated, 'matched', _matched,
      'unchanged', _unchanged, 'unmatched', _unmatched, 'ambiguous', _ambiguous),
    _changes)
  RETURNING id INTO _snap_id;

  -- Apply changes atomically
  UPDATE public.products p
     SET stock = (c->>'new')::int, updated_at = now()
    FROM jsonb_array_elements(_changes) c
   WHERE p.id = (c->>'product_id')::uuid;

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, meta)
  VALUES (_uid, 'ai_stock_sync_apply', 'stock_sync_snapshot', _snap_id::text,
    jsonb_build_object('updated', _updated, 'matched', _matched,
      'unchanged', _unchanged, 'unmatched', _unmatched, 'ambiguous', _ambiguous));

  snapshot_id := _snap_id;
  updated := _updated;
  unchanged := _unchanged;
  unmatched := _unmatched;
  ambiguous := _ambiguous;
  matched := _matched;
  changes := _changes;
  RETURN NEXT;
END; $function$;

-- Rollback function
CREATE OR REPLACE FUNCTION public.rollback_ai_stock_sync(_snapshot_id uuid)
 RETURNS TABLE(restored integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _changes jsonb;
  _already timestamptz;
  _restored int := 0;
BEGIN
  IF NOT public.is_admin_any(_uid) THEN RAISE EXCEPTION 'unauthorized'; END IF;

  SELECT changes, rolled_back_at INTO _changes, _already
  FROM public.stock_sync_snapshots WHERE id = _snapshot_id;

  IF _changes IS NULL THEN RAISE EXCEPTION 'snapshot_not_found'; END IF;
  IF _already IS NOT NULL THEN RAISE EXCEPTION 'snapshot_already_rolled_back'; END IF;

  UPDATE public.products p
     SET stock = (c->>'old')::int, updated_at = now()
    FROM jsonb_array_elements(_changes) c
   WHERE p.id = (c->>'product_id')::uuid;

  GET DIAGNOSTICS _restored = ROW_COUNT;

  UPDATE public.stock_sync_snapshots
     SET rolled_back_at = now(), rolled_back_by = _uid
   WHERE id = _snapshot_id;

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, meta)
  VALUES (_uid, 'ai_stock_sync_rollback', 'stock_sync_snapshot', _snapshot_id::text,
    jsonb_build_object('restored', _restored));

  restored := _restored;
  RETURN NEXT;
END; $function$;
