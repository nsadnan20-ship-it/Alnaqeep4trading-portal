
-- Fix ambiguous order_code by renaming RETURNS TABLE columns
CREATE OR REPLACE FUNCTION public.create_order(_items jsonb, _notes text DEFAULT NULL::text)
 RETURNS TABLE(order_id uuid, order_code text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid UUID := auth.uid();
  _tier customer_tier;
  _approved BOOLEAN;
  _total NUMERIC(12,2) := 0;
  _new_order_id UUID;
  _new_order_code TEXT;
  _recent_count INT;
  _item JSONB;
  _price NUMERIC(12,2);
  _pname TEXT;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;

  SELECT p.tier, p.is_approved INTO _tier, _approved FROM profiles p WHERE p.id = _uid;
  IF NOT COALESCE(_approved, false) THEN RAISE EXCEPTION 'account_not_approved'; END IF;

  SELECT COUNT(*) INTO _recent_count FROM orders o
    WHERE o.user_id = _uid AND o.created_at > now() - interval '2 minutes';
  IF _recent_count >= 3 THEN RAISE EXCEPTION 'duplicate_order_rate_limit'; END IF;

  FOR _item IN SELECT * FROM jsonb_array_elements(_items) LOOP
    SELECT pp.price INTO _price FROM product_prices pp
      WHERE pp.product_id = (_item->>'product_id')::uuid AND pp.tier = _tier;
    IF _price IS NULL THEN RAISE EXCEPTION 'price_missing'; END IF;
    _total := _total + (_price * (_item->>'quantity')::int);
  END LOOP;

  INSERT INTO orders (user_id, tier, total, notes, status)
    VALUES (_uid, _tier, _total, _notes, 'pending')
    RETURNING orders.id, orders.order_code INTO _new_order_id, _new_order_code;

  FOR _item IN SELECT * FROM jsonb_array_elements(_items) LOOP
    SELECT p.name INTO _pname FROM products p WHERE p.id = (_item->>'product_id')::uuid;
    SELECT pp.price INTO _price FROM product_prices pp
      WHERE pp.product_id = (_item->>'product_id')::uuid AND pp.tier = _tier;
    INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, subtotal)
      VALUES (
        _new_order_id,
        (_item->>'product_id')::uuid,
        _pname,
        (_item->>'quantity')::int,
        _price,
        _price * (_item->>'quantity')::int
      );
  END LOOP;

  order_id := _new_order_id;
  order_code := _new_order_code;
  RETURN NEXT;
END; $function$;

-- Add rating / feedback to orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS rating SMALLINT CHECK (rating BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS feedback TEXT,
  ADD COLUMN IF NOT EXISTS rated_at TIMESTAMPTZ;

-- Allow customer to update own order rating (policy for own updates)
DROP POLICY IF EXISTS "own orders rate" ON public.orders;
CREATE POLICY "own orders rate" ON public.orders
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Ticker offer items
CREATE TABLE IF NOT EXISTS public.offer_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  price NUMERIC(12,2),
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.offer_items TO anon, authenticated;
GRANT ALL ON public.offer_items TO service_role;
GRANT INSERT, UPDATE, DELETE ON public.offer_items TO authenticated;

ALTER TABLE public.offer_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "offer_items read" ON public.offer_items;
CREATE POLICY "offer_items read" ON public.offer_items
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "offer_items admin write" ON public.offer_items;
CREATE POLICY "offer_items admin write" ON public.offer_items
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'))
  WITH CHECK (has_role(auth.uid(), 'admin'));
