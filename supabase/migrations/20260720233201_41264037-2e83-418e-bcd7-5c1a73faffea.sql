
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS notifications_order_id_idx ON public.notifications(order_id);

CREATE OR REPLACE FUNCTION public.notify_order_created()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.notifications (audience, user_id, order_id, title, body)
  VALUES ('user', NEW.user_id, NEW.id, 'تم استلام طلبك ' || COALESCE(NEW.order_code, '#'||NEW.order_number),
          'اضغط لعرض تفاصيل الطلب وتنزيل ملف Excel.');
  INSERT INTO public.notifications (audience, order_id, title, body)
  VALUES ('admin', NEW.id, 'طلب جديد ' || COALESCE(NEW.order_code, '#'||NEW.order_number), 'راجع الطلب وحدّث حالته.');
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_notify_order_created ON public.orders;
CREATE TRIGGER trg_notify_order_created AFTER INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.notify_order_created();

CREATE OR REPLACE FUNCTION public.notify_order_status_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE label TEXT;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    label := CASE NEW.status
      WHEN 'pending' THEN 'قيد المراجعة'
      WHEN 'confirmed' THEN 'تم التأكيد'
      WHEN 'preparing' THEN 'قيد التجهيز'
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
END; $$;

DROP TRIGGER IF EXISTS trg_notify_order_status ON public.orders;
CREATE TRIGGER trg_notify_order_status AFTER UPDATE OF status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.notify_order_status_change();
