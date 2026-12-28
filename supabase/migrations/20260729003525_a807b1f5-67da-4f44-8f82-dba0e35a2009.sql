
-- Latest per-SKU total stock across warehouses from ai_stock_snapshot
CREATE OR REPLACE VIEW public.ai_stock_latest_by_sku AS
WITH latest AS (
  SELECT DISTINCT ON (sku, warehouse) sku, warehouse, quantity, created_at
  FROM public.ai_stock_snapshot
  ORDER BY sku, warehouse, created_at DESC
)
SELECT sku, SUM(COALESCE(quantity,0))::numeric AS total_qty, MAX(created_at) AS last_snapshot
FROM latest
GROUP BY sku;

GRANT SELECT ON public.ai_stock_latest_by_sku TO authenticated, service_role;

-- Preview: how many rows in ai_stock_latest_by_sku match products (by sku OR barcode),
-- how many would actually change (rounded quantity differs), and a sample of unmatched SKUs.
CREATE OR REPLACE FUNCTION public.preview_ai_stock_sync()
RETURNS TABLE(
  ai_skus integer,
  matched integer,
  will_update integer,
  unchanged integer,
  unmatched integer,
  sample_unmatched jsonb,
  sample_changes jsonb
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
BEGIN
  IF NOT public.is_admin_any(_uid) THEN RAISE EXCEPTION 'unauthorized'; END IF;

  RETURN QUERY
  WITH src AS (SELECT * FROM public.ai_stock_latest_by_sku),
  joined AS (
    SELECT s.sku AS ai_sku, s.total_qty,
           p.id AS product_id, p.sku AS p_sku, p.barcode AS p_barcode,
           p.name AS p_name, p.stock AS p_stock
    FROM src s
    LEFT JOIN public.products p
      ON (p.deleted_at IS NULL)
     AND ((p.sku IS NOT NULL AND p.sku = s.sku)
       OR (p.barcode IS NOT NULL AND p.barcode = s.sku))
  )
  SELECT
    (SELECT COUNT(*) FROM src)::int AS ai_skus,
    COUNT(*) FILTER (WHERE product_id IS NOT NULL)::int AS matched,
    COUNT(*) FILTER (WHERE product_id IS NOT NULL
                      AND FLOOR(COALESCE(total_qty,0))::int IS DISTINCT FROM COALESCE(p_stock,0))::int AS will_update,
    COUNT(*) FILTER (WHERE product_id IS NOT NULL
                      AND FLOOR(COALESCE(total_qty,0))::int = COALESCE(p_stock,0))::int AS unchanged,
    COUNT(*) FILTER (WHERE product_id IS NULL)::int AS unmatched,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('sku', ai_sku, 'qty', total_qty))
              FROM (SELECT ai_sku, total_qty FROM joined WHERE product_id IS NULL LIMIT 50) u), '[]'::jsonb) AS sample_unmatched,
    COALESCE((SELECT jsonb_agg(jsonb_build_object(
                'sku', p_sku, 'name', p_name, 'old', p_stock, 'new', FLOOR(COALESCE(total_qty,0))::int))
              FROM (SELECT p_sku, p_name, p_stock, total_qty FROM joined
                    WHERE product_id IS NOT NULL
                      AND FLOOR(COALESCE(total_qty,0))::int IS DISTINCT FROM COALESCE(p_stock,0)
                    LIMIT 50) c), '[]'::jsonb) AS sample_changes
  FROM joined;
END; $$;

REVOKE ALL ON FUNCTION public.preview_ai_stock_sync() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.preview_ai_stock_sync() TO authenticated;

-- Apply: update ONLY products.stock for matched rows. No inserts, no other columns changed.
-- Returns totals: updated / unchanged / unmatched.
CREATE OR REPLACE FUNCTION public.apply_ai_stock_sync()
RETURNS TABLE(updated integer, unchanged integer, unmatched integer, matched integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _updated int := 0;
  _matched int := 0;
  _unchanged int := 0;
  _unmatched int := 0;
BEGIN
  IF NOT public.is_admin_any(_uid) THEN RAISE EXCEPTION 'unauthorized'; END IF;

  WITH src AS (SELECT * FROM public.ai_stock_latest_by_sku),
  joined AS (
    SELECT s.sku AS ai_sku, s.total_qty, p.id AS product_id, p.stock AS p_stock
    FROM src s
    LEFT JOIN public.products p
      ON (p.deleted_at IS NULL)
     AND ((p.sku IS NOT NULL AND p.sku = s.sku)
       OR (p.barcode IS NOT NULL AND p.barcode = s.sku))
  ),
  upd AS (
    UPDATE public.products p
       SET stock = FLOOR(COALESCE(j.total_qty,0))::int,
           updated_at = now()
      FROM joined j
     WHERE p.id = j.product_id
       AND FLOOR(COALESCE(j.total_qty,0))::int IS DISTINCT FROM COALESCE(p.stock,0)
     RETURNING p.id
  ),
  stats AS (
    SELECT
      (SELECT COUNT(*) FROM upd)::int AS u,
      COUNT(*) FILTER (WHERE product_id IS NOT NULL)::int AS m,
      COUNT(*) FILTER (WHERE product_id IS NOT NULL
                        AND FLOOR(COALESCE(total_qty,0))::int = COALESCE(p_stock,0))::int AS un,
      COUNT(*) FILTER (WHERE product_id IS NULL)::int AS nm
    FROM joined
  )
  SELECT u, m, un, nm INTO _updated, _matched, _unchanged, _unmatched FROM stats;

  INSERT INTO public.audit_logs (actor_id, action, entity, meta)
  VALUES (_uid, 'ai_stock_sync_apply', 'products',
          jsonb_build_object('updated', _updated, 'matched', _matched,
                             'unchanged', _unchanged, 'unmatched', _unmatched));

  updated := _updated;
  unchanged := _unchanged;
  unmatched := _unmatched;
  matched := _matched;
  RETURN NEXT;
END; $$;

REVOKE ALL ON FUNCTION public.apply_ai_stock_sync() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.apply_ai_stock_sync() TO authenticated;
