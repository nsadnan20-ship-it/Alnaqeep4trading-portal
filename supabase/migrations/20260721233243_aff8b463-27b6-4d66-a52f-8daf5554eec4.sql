
CREATE OR REPLACE FUNCTION public.notify_order_status_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE label TEXT;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    label := CASE NEW.status
      WHEN 'pending' THEN 'تم استلام الطلب'
      WHEN 'reviewing' THEN 'جاري المراجعة'
      WHEN 'confirmed' THEN 'تم التأكيد'
      WHEN 'preparing' THEN 'جاري التجهيز'
      WHEN 'out_for_delivery' THEN 'خرج للتسليم'
      WHEN 'delivered' THEN 'تم التسليم'
      WHEN 'cancelled' THEN 'ملغى'
      ELSE NEW.status::text
    END;
    INSERT INTO public.notifications (audience, user_id, order_id, title, body)
    VALUES ('user', NEW.user_id, NEW.id,
            'تحديث حالة طلبك ' || COALESCE(NEW.order_code, '#'||NEW.order_number),
            'الحالة الجديدة: ' || label);
  END IF;
  RETURN NEW;
END; $function$;
