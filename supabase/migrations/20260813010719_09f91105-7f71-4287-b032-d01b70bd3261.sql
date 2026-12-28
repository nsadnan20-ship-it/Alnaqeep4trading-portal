CREATE OR REPLACE FUNCTION public.search_products(_q text)
RETURNS SETOF products
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH q AS (SELECT public.ar_normalize(_q) AS n, btrim(coalesce(_q,'')) AS raw)
  SELECT p.* FROM products p, q
   WHERE p.deleted_at IS NULL AND p.is_active
     AND q.n <> ''
     AND (
       p.sku = q.raw OR p.barcode = q.raw
       OR public.ar_normalize(p.sku) = q.n
       OR p.search_norm LIKE q.n || '%'
       OR p.search_norm LIKE '% ' || q.n || '%'
       OR (length(q.n) >= 3 AND p.search_norm % q.n)
       OR (length(q.n) >= 3 AND word_similarity(q.n, p.search_norm) >= 0.5)
     )
   ORDER BY
     (p.sku = q.raw OR p.barcode = q.raw) DESC,
     (p.search_norm LIKE q.n || '%') DESC,
     GREATEST(similarity(p.search_norm, q.n), word_similarity(q.n, p.search_norm)) DESC,
     p.name ASC
   LIMIT 200;
$function$;