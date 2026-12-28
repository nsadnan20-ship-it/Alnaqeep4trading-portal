CREATE OR REPLACE FUNCTION public.ar_normalize(_t TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT btrim(regexp_replace(
    translate(
      regexp_replace(lower(coalesce(_t,'')), '[\u064B-\u065F\u0670\u0640]', '', 'g'),
      'أإآٱىئؤة٠١٢٣٤٥٦٧٨٩',
      'اااايياه0123456789'),
    '\s+', ' ', 'g'));
$$;

REVOKE EXECUTE ON FUNCTION public.ar_normalize(TEXT) FROM anon;

UPDATE public.products SET updated_at = updated_at;