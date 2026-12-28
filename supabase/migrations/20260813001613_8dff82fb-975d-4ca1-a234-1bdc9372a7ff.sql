-- ============ المرحلة 3: ذرية الطلب + سلطة السعر الخادمية + اللقطات ============

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS item_code TEXT,
  ADD COLUMN IF NOT EXISTS product_name_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS unit_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS discount_snapshot NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_snapshot NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS line_total NUMERIC(14,2);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS price_snapshot JSONB,
  ADD COLUMN IF NOT EXISTS invoice_snapshot JSONB,
  ADD COLUMN IF NOT EXISTS last_admin_edit_at TIMESTAMPTZ;

-- تعبئة رجعية للسجلات القائمة (متوافق مع الخلف)
UPDATE public.order_items oi
SET product_name_snapshot = COALESCE(oi.product_name_snapshot, oi.product_name),
    item_code = COALESCE(oi.item_code, p.sku, p.barcode),
    unit_snapshot = COALESCE(oi.unit_snapshot, p.unit, 'قطعة'),
    line_total = COALESCE(oi.line_total, oi.unit_price * COALESCE(oi.approved_quantity, oi.quantity))
FROM public.products p
WHERE p.id = oi.product_id;

-- إجمالي السطر دائمًا محسوب خادميًا من اللقطة
CREATE OR REPLACE FUNCTION public.order_item_compute_line()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.product_name_snapshot := COALESCE(NEW.product_name_snapshot, NEW.product_name);
  NEW.unit_snapshot := COALESCE(NEW.unit_snapshot, 'قطعة');
  NEW.discount_snapshot := COALESCE(NEW.discount_snapshot, 0);
  NEW.tax_snapshot := COALESCE(NEW.tax_snapshot, 0);
  NEW.line_total := ROUND(
    (NEW.unit_price * COALESCE(NEW.approved_quantity, NEW.quantity))
    - NEW.discount_snapshot + NEW.tax_snapshot, 2);
  NEW.subtotal := NEW.line_total;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_order_item_compute_line ON public.order_items;
CREATE TRIGGER trg_order_item_compute_line
  BEFORE INSERT OR UPDATE ON public.order_items
  FOR EACH ROW EXECUTE FUNCTION public.order_item_compute_line();

-- إعادة بناء لقطة الفاتورة وإجمالي الطلب بعد أي تعديل إداري على الأسطر
CREATE OR REPLACE FUNCTION public.rebuild_invoice_snapshot(_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _snap JSONB; _total NUMERIC(14,2);
BEGIN
  SELECT COALESCE(SUM(oi.line_total), 0),
         jsonb_build_object(
           'generated_at', now(),
           'lines', COALESCE(jsonb_agg(jsonb_build_object(
             'order_item_id', oi.id,
             'product_id', oi.product_id,
             'item_code', oi.item_code,
             'product_name_snapshot', oi.product_name_snapshot,
             'unit_snapshot', oi.unit_snapshot,
             'quantity', oi.quantity,
             'approved_quantity', oi.approved_quantity,
             'unit_price_snapshot', oi.unit_price,
             'discount_snapshot', oi.discount_snapshot,
             'tax_snapshot', oi.tax_snapshot,
             'line_total', oi.line_total
           ) ORDER BY oi.id), '[]'::jsonb))
    INTO _total, _snap
  FROM public.order_items oi WHERE oi.order_id = _order_id;

  _snap := _snap || jsonb_build_object('grand_total', _total,
                                       'lines_count', jsonb_array_length(_snap->'lines'));

  UPDATE public.orders o
     SET invoice_snapshot = _snap,
         total = _total,
         updated_at = now()
   WHERE o.id = _order_id;
  RETURN _snap;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rebuild_invoice_snapshot(UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.order_items_after_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _order UUID;
BEGIN
  _order := CASE WHEN TG_OP = 'DELETE' THEN OLD.order_id ELSE NEW.order_id END;
  PERFORM public.rebuild_invoice_snapshot(_order);
  IF TG_OP <> 'INSERT' THEN
    UPDATE public.orders SET last_admin_edit_at = now() WHERE id = _order;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_order_items_after_change ON public.order_items;
CREATE TRIGGER trg_order_items_after_change
  AFTER INSERT OR UPDATE OR DELETE ON public.order_items
  FOR EACH ROW EXECUTE FUNCTION public.order_items_after_change();

-- حذف صنف يُعتبر تعديلًا يُنبَّه به العميل (المشغل الحالي يغطي UPDATE/DELETE)

-- ============ إنشاء الطلب: معاملة واحدة All-or-Nothing ============
CREATE OR REPLACE FUNCTION public.create_order(_items JSONB, _notes TEXT DEFAULT NULL)
RETURNS TABLE(order_id UUID, order_code TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid UUID := auth.uid();
  _tier customer_tier;
  _approved BOOLEAN;
  _total NUMERIC(14,2) := 0;
  _new_order_id UUID;
  _new_order_code TEXT;
  _recent_count INT;
  _item JSONB;
  _pid UUID;
  _qty INT;
  _price NUMERIC(12,2);
  _prod RECORD;
  _price_snap JSONB := '[]'::jsonb;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;

  SELECT p.tier, p.is_approved INTO _tier, _approved FROM profiles p WHERE p.id = _uid;
  IF NOT COALESCE(_approved, false) THEN RAISE EXCEPTION 'account_not_approved'; END IF;

  SELECT COUNT(*) INTO _recent_count FROM orders o
    WHERE o.user_id = _uid AND o.created_at > now() - interval '2 minutes';
  IF _recent_count >= 3 THEN RAISE EXCEPTION 'duplicate_order_rate_limit'; END IF;

  IF _items IS NULL OR jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) = 0 THEN
    RAISE EXCEPTION 'empty_order';
  END IF;

  -- رأس الفاتورة أولًا داخل نفس المعاملة
  INSERT INTO orders (user_id, tier, total, notes, status)
    VALUES (_uid, _tier, 0, _notes, 'pending')
    RETURNING orders.id, orders.order_code INTO _new_order_id, _new_order_code;

  FOR _item IN SELECT * FROM jsonb_array_elements(_items) LOOP
    _pid := (_item->>'product_id')::uuid;
    _qty := FLOOR(COALESCE((_item->>'quantity')::numeric, 0))::int;
    IF _qty IS NULL OR _qty <= 0 THEN RAISE EXCEPTION 'invalid_quantity'; END IF;

    SELECT p.id, p.name, p.unit, p.sku, p.barcode, p.is_active, p.deleted_at
      INTO _prod FROM products p WHERE p.id = _pid;
    IF _prod.id IS NULL OR _prod.deleted_at IS NOT NULL OR NOT _prod.is_active THEN
      RAISE EXCEPTION 'product_unavailable';
    END IF;

    -- سلطة السعر خادميًا: يُقرأ من الأسعار المعتمدة لفئة العميل، ويُتجاهل أي سعر من الواجهة.
    SELECT pp.price INTO _price FROM product_prices pp
      WHERE pp.product_id = _pid AND pp.tier = _tier;
    IF _price IS NULL THEN RAISE EXCEPTION 'price_missing'; END IF;

    INSERT INTO order_items (
      order_id, product_id, product_name, product_name_snapshot, item_code,
      unit_snapshot, quantity, unit_price, subtotal, discount_snapshot, tax_snapshot
    ) VALUES (
      _new_order_id, _pid, _prod.name, _prod.name, COALESCE(_prod.sku, _prod.barcode),
      COALESCE(_prod.unit, 'قطعة'), _qty, _price, _price * _qty, 0, 0
    );

    _total := _total + (_price * _qty);
    _price_snap := _price_snap || jsonb_build_object(
      'product_id', _pid, 'item_code', COALESCE(_prod.sku, _prod.barcode),
      'tier', _tier, 'unit_price', _price, 'quantity', _qty, 'source', 'product_prices');
  END LOOP;

  UPDATE orders SET
      total = _total,
      price_snapshot = jsonb_build_object('tier', _tier, 'captured_at', now(), 'lines', _price_snap)
    WHERE id = _new_order_id;

  -- لقطة الفاتورة + تسجيل الحالة التشغيلية داخل نفس المعاملة
  PERFORM public.rebuild_invoice_snapshot(_new_order_id);
  INSERT INTO order_status_history (order_id, status, note, changed_by)
    VALUES (_new_order_id, 'pending', 'تم إنشاء الطلب', _uid);

  order_id := _new_order_id;
  order_code := _new_order_code;
  RETURN NEXT;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_order(JSONB, TEXT) TO authenticated;