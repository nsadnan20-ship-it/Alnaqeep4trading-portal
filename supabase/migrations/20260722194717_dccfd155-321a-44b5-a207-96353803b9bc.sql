
-- Update notify_order_created: admin notification titled "طلب وارد" with customer name
CREATE OR REPLACE FUNCTION public.notify_order_created()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _customer_name TEXT;
  _shop_name TEXT;
BEGIN
  SELECT full_name, shop_name INTO _customer_name, _shop_name FROM public.profiles WHERE id = NEW.user_id;

  -- Notify customer (unchanged behavior)
  INSERT INTO public.notifications (audience, user_id, order_id, title, body)
  VALUES ('user', NEW.user_id, NEW.id,
          'تم استلام طلبك ' || COALESCE(NEW.order_code, '#'||NEW.order_number),
          'اضغط لعرض تفاصيل الطلب وتنزيل ملف Excel.');

  -- Notify admin: title = "طلب وارد", body = customer name + order code
  INSERT INTO public.notifications (audience, order_id, title, body)
  VALUES ('admin', NEW.id,
          'طلب وارد',
          'من: ' || COALESCE(_customer_name, 'عميل') ||
          COALESCE(' - ' || _shop_name, '') ||
          ' — ' || COALESCE(NEW.order_code, '#'||NEW.order_number));
  RETURN NEW;
END; $function$;

-- Update search_products: sort by SKU ascending
CREATE OR REPLACE FUNCTION public.search_products(_q text)
 RETURNS SETOF products
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT * FROM products
  WHERE deleted_at IS NULL AND is_active = true
    AND (
      to_tsvector('simple', coalesce(name,'') || ' ' || coalesce(description,'') || ' ' || coalesce(barcode,'') || ' ' || coalesce(sku,''))
        @@ plainto_tsquery('simple', _q)
      OR name ILIKE '%'||_q||'%'
      OR barcode = _q
      OR sku = _q
    )
  ORDER BY sku ASC NULLS LAST, name ASC
  LIMIT 200;
$function$;
