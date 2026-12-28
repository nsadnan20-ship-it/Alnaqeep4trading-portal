-- Renumber orders sequentially starting from 1 and format codes as ORD-001
WITH ranked AS (
  SELECT id, row_number() OVER (ORDER BY created_at, id) AS rn FROM public.orders
)
UPDATE public.orders o
SET order_number = r.rn,
    order_code = 'ORD-' || LPAD(r.rn::text, 3, '0')
FROM ranked r
WHERE o.id = r.id;

SELECT setval('orders_order_number_seq', COALESCE((SELECT MAX(order_number) FROM public.orders), 0) + 1, false);

CREATE OR REPLACE FUNCTION public.set_order_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.order_code IS NULL THEN
    NEW.order_code := 'ORD-' || LPAD(NEW.order_number::text, 3, '0');
  END IF;
  RETURN NEW;
END; $function$;