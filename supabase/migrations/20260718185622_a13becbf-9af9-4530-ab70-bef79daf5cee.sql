
-- 1. Products
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS sku TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_products_active ON public.products(is_active) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_products_barcode ON public.products(barcode);
CREATE INDEX IF NOT EXISTS idx_products_sku ON public.products(sku);
CREATE INDEX IF NOT EXISTS idx_products_search ON public.products USING gin (
  to_tsvector('simple', coalesce(name,'') || ' ' || coalesce(description,'') || ' ' || coalesce(barcode,'') || ' ' || coalesce(sku,''))
);

-- 2. Orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS order_code TEXT,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

UPDATE public.orders SET order_code = 'ORD-' || LPAD(order_number::text, 6, '0') WHERE order_code IS NULL;

CREATE OR REPLACE FUNCTION public.set_order_code()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.order_code IS NULL THEN
    NEW.order_code := 'ORD-' || LPAD(NEW.order_number::text, 6, '0');
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_set_order_code ON public.orders;
CREATE TRIGGER trg_set_order_code BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_order_code();

CREATE INDEX IF NOT EXISTS idx_orders_user ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);

-- 3. Order status history
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status order_status NOT NULL,
  note TEXT,
  changed_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.order_status_history TO authenticated;
GRANT ALL ON public.order_status_history TO service_role;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read own order timeline" ON public.order_status_history;
CREATE POLICY "read own order timeline" ON public.order_status_history FOR SELECT
  USING (EXISTS (SELECT 1 FROM orders o WHERE o.id = order_id AND (o.user_id = auth.uid() OR has_role(auth.uid(),'admin'))));
DROP POLICY IF EXISTS "admin insert timeline" ON public.order_status_history;
CREATE POLICY "admin insert timeline" ON public.order_status_history FOR INSERT
  WITH CHECK (has_role(auth.uid(),'admin') OR EXISTS (SELECT 1 FROM orders o WHERE o.id = order_id AND o.user_id = auth.uid()));

CREATE INDEX IF NOT EXISTS idx_order_history_order ON public.order_status_history(order_id, created_at);

CREATE OR REPLACE FUNCTION public.log_order_status_change()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO public.order_status_history (order_id, status, changed_by)
    VALUES (NEW.id, NEW.status, auth.uid());
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_log_order_status ON public.orders;
CREATE TRIGGER trg_log_order_status AFTER INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.log_order_status_change();

-- 4. Login history
CREATE TABLE IF NOT EXISTS public.login_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ip_address TEXT,
  user_agent TEXT,
  device TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.login_history TO authenticated;
GRANT ALL ON public.login_history TO service_role;
ALTER TABLE public.login_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own login history" ON public.login_history;
CREATE POLICY "own login history" ON public.login_history FOR SELECT
  USING (auth.uid() = user_id OR has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "insert own login" ON public.login_history;
CREATE POLICY "insert own login" ON public.login_history FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_login_history_user ON public.login_history(user_id, created_at DESC);

-- 5. Currency settings
ALTER TABLE public.admin_settings
  ADD COLUMN IF NOT EXISTS currency_code TEXT NOT NULL DEFAULT 'SAR',
  ADD COLUMN IF NOT EXISTS currency_symbol TEXT NOT NULL DEFAULT 'ر.س',
  ADD COLUMN IF NOT EXISTS currency_decimals INTEGER NOT NULL DEFAULT 2;

-- 6. Atomic order creation
CREATE OR REPLACE FUNCTION public.create_order(
  _items JSONB,
  _notes TEXT DEFAULT NULL
) RETURNS TABLE(order_id UUID, order_code TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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

  SELECT tier, is_approved INTO _tier, _approved FROM profiles WHERE id = _uid;
  IF NOT COALESCE(_approved, false) THEN RAISE EXCEPTION 'account_not_approved'; END IF;

  SELECT COUNT(*) INTO _recent_count FROM orders
    WHERE user_id = _uid AND created_at > now() - interval '2 minutes';
  IF _recent_count >= 3 THEN RAISE EXCEPTION 'duplicate_order_rate_limit'; END IF;

  FOR _item IN SELECT * FROM jsonb_array_elements(_items) LOOP
    SELECT price INTO _price FROM product_prices
      WHERE product_id = (_item->>'product_id')::uuid AND tier = _tier;
    IF _price IS NULL THEN RAISE EXCEPTION 'price_missing'; END IF;
    _total := _total + (_price * (_item->>'quantity')::int);
  END LOOP;

  INSERT INTO orders (user_id, tier, total, notes, status)
    VALUES (_uid, _tier, _total, _notes, 'pending')
    RETURNING id, order_code INTO _new_order_id, _new_order_code;

  FOR _item IN SELECT * FROM jsonb_array_elements(_items) LOOP
    SELECT p.name INTO _pname FROM products p WHERE p.id = (_item->>'product_id')::uuid;
    SELECT price INTO _price FROM product_prices
      WHERE product_id = (_item->>'product_id')::uuid AND tier = _tier;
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

  RETURN QUERY SELECT _new_order_id, _new_order_code;
END; $$;

GRANT EXECUTE ON FUNCTION public.create_order(JSONB, TEXT) TO authenticated;

-- 7. Full-text search RPC
CREATE OR REPLACE FUNCTION public.search_products(_q TEXT)
RETURNS SETOF public.products
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT * FROM products
  WHERE deleted_at IS NULL AND is_active = true
    AND (
      to_tsvector('simple', coalesce(name,'') || ' ' || coalesce(description,'') || ' ' || coalesce(barcode,'') || ' ' || coalesce(sku,''))
        @@ plainto_tsquery('simple', _q)
      OR name ILIKE '%'||_q||'%'
      OR barcode = _q
      OR sku = _q
    )
  ORDER BY is_featured DESC, name
  LIMIT 100;
$$;

GRANT EXECUTE ON FUNCTION public.search_products(TEXT) TO authenticated;
