ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS stock_deducted boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.apply_order_stock()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status = 'confirmed' AND COALESCE(OLD.status::text,'') <> 'confirmed' AND NOT COALESCE(OLD.stock_deducted, false) THEN
    UPDATE public.products p
       SET stock = GREATEST(0, COALESCE(p.stock,0) - oi.qty)
      FROM (
        SELECT product_id, SUM(COALESCE(approved_quantity, quantity))::int AS qty
          FROM public.order_items
         WHERE order_id = NEW.id AND product_id IS NOT NULL
         GROUP BY product_id
      ) oi
     WHERE p.id = oi.product_id;
    NEW.stock_deducted := true;
  ELSIF NEW.status = 'cancelled' AND COALESCE(OLD.stock_deducted, false) THEN
    UPDATE public.products p
       SET stock = COALESCE(p.stock,0) + oi.qty
      FROM (
        SELECT product_id, SUM(COALESCE(approved_quantity, quantity))::int AS qty
          FROM public.order_items
         WHERE order_id = NEW.id AND product_id IS NOT NULL
         GROUP BY product_id
      ) oi
     WHERE p.id = oi.product_id;
    NEW.stock_deducted := false;
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_apply_order_stock ON public.orders;
CREATE TRIGGER trg_apply_order_stock
BEFORE UPDATE OF status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.apply_order_stock();