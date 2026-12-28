-- ============ 1. DEVICE BINDING ============
CREATE TABLE IF NOT EXISTS public.user_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  device_id text NOT NULL,
  device_label text,
  user_agent text,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.user_devices TO authenticated;
GRANT ALL ON public.user_devices TO service_role;
ALTER TABLE public.user_devices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own device read" ON public.user_devices FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "staff read devices" ON public.user_devices FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "admin delete devices" ON public.user_devices FOR DELETE TO authenticated USING (public.is_admin_any(auth.uid()));

CREATE TABLE IF NOT EXISTS public.device_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  device_id text NOT NULL,
  device_label text,
  user_agent text,
  status text NOT NULL DEFAULT 'pending',
  decision_reason text,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS device_change_requests_pending_uniq
  ON public.device_change_requests (user_id, device_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS device_change_requests_status_idx ON public.device_change_requests (status, created_at DESC);

GRANT SELECT ON public.device_change_requests TO authenticated;
GRANT ALL ON public.device_change_requests TO service_role;
ALTER TABLE public.device_change_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own requests read" ON public.device_change_requests FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "staff read requests" ON public.device_change_requests FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));

CREATE TRIGGER user_devices_updated_at BEFORE UPDATE ON public.user_devices
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER device_change_requests_updated_at BEFORE UPDATE ON public.device_change_requests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Register / verify the device of the current user.
-- Returns: 'ok' | 'bound' | 'blocked' | 'no_session'
CREATE OR REPLACE FUNCTION public.register_device(_device_id text, _device_label text DEFAULT NULL, _user_agent text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _existing public.user_devices%ROWTYPE;
BEGIN
  IF _uid IS NULL THEN RETURN 'no_session'; END IF;
  IF _device_id IS NULL OR length(trim(_device_id)) < 8 THEN RETURN 'no_session'; END IF;
  -- Staff accounts are exempt (support / multi-workstation usage)
  IF public.is_staff(_uid) THEN RETURN 'ok'; END IF;

  SELECT * INTO _existing FROM public.user_devices WHERE user_id = _uid;

  IF NOT FOUND THEN
    INSERT INTO public.user_devices (user_id, device_id, device_label, user_agent)
    VALUES (_uid, _device_id, _device_label, _user_agent);
    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, meta)
    VALUES (_uid, 'device_bound', 'user_device', _uid::text, jsonb_build_object('device_id', _device_id, 'label', _device_label));
    RETURN 'bound';
  END IF;

  IF _existing.device_id = _device_id THEN
    UPDATE public.user_devices SET last_seen_at = now(), user_agent = COALESCE(_user_agent, user_agent) WHERE user_id = _uid;
    RETURN 'ok';
  END IF;

  INSERT INTO public.device_change_requests (user_id, device_id, device_label, user_agent)
  VALUES (_uid, _device_id, _device_label, _user_agent)
  ON CONFLICT DO NOTHING;

  INSERT INTO public.notifications (audience, title, body)
  VALUES ('admin', 'طلب تغيير جهاز',
          'حاول أحد العملاء الدخول من جهاز جديد — راجع طلبات تغيير الأجهزة.');

  RETURN 'blocked';
END;
$$;
REVOKE ALL ON FUNCTION public.register_device(text, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.register_device(text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.decide_device_request(_request_id uuid, _approve boolean, _reason text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _req public.device_change_requests%ROWTYPE;
BEGIN
  IF _uid IS NULL OR NOT (public.is_admin_any(_uid) OR public.can_manage_customers(_uid)) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  SELECT * INTO _req FROM public.device_change_requests WHERE id = _request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'request_not_found'; END IF;
  IF _req.status <> 'pending' THEN RETURN _req.status; END IF;

  IF _approve THEN
    DELETE FROM public.user_devices WHERE user_id = _req.user_id;
    INSERT INTO public.user_devices (user_id, device_id, device_label, user_agent)
    VALUES (_req.user_id, _req.device_id, _req.device_label, _req.user_agent);

    UPDATE public.device_change_requests
      SET status = 'approved', decided_by = _uid, decided_at = now(), decision_reason = _reason
      WHERE id = _request_id;
    UPDATE public.device_change_requests
      SET status = 'rejected', decided_by = _uid, decided_at = now(),
          decision_reason = 'تم اعتماد جهاز آخر'
      WHERE user_id = _req.user_id AND status = 'pending';

    INSERT INTO public.notifications (audience, user_id, title, body)
    VALUES ('user', _req.user_id, 'تم اعتماد جهازك الجديد', 'يمكنك الآن تسجيل الدخول من جهازك الجديد.');
  ELSE
    UPDATE public.device_change_requests
      SET status = 'rejected', decided_by = _uid, decided_at = now(), decision_reason = _reason
      WHERE id = _request_id;
    INSERT INTO public.notifications (audience, user_id, title, body)
    VALUES ('user', _req.user_id, 'تم رفض طلب تغيير الجهاز', COALESCE(_reason, 'يرجى التواصل مع إدارة المتجر.'));
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, meta)
  VALUES (_uid, CASE WHEN _approve THEN 'device_change_approved' ELSE 'device_change_rejected' END,
          'device_change_request', _request_id::text,
          jsonb_build_object('user_id', _req.user_id, 'device_id', _req.device_id, 'reason', _reason));

  RETURN CASE WHEN _approve THEN 'approved' ELSE 'rejected' END;
END;
$$;
REVOKE ALL ON FUNCTION public.decide_device_request(uuid, boolean, text) FROM public;
GRANT EXECUTE ON FUNCTION public.decide_device_request(uuid, boolean, text) TO authenticated;

-- Admin: unbind a device manually (forces re-binding on next login)
CREATE OR REPLACE FUNCTION public.unbind_user_device(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL OR NOT (public.is_admin_any(_uid) OR public.can_manage_customers(_uid)) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  DELETE FROM public.user_devices WHERE user_id = _user_id;
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, meta)
  VALUES (_uid, 'device_unbound', 'user_device', _user_id::text, '{}'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.unbind_user_device(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.unbind_user_device(uuid) TO authenticated;

-- ============ 2. LOW STOCK SETTINGS ============
ALTER TABLE public.admin_settings
  ADD COLUMN IF NOT EXISTS low_stock_mode text NOT NULL DEFAULT 'percent',
  ADD COLUMN IF NOT EXISTS low_stock_percent integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS low_stock_fixed integer NOT NULL DEFAULT 5;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS stock_baseline integer NOT NULL DEFAULT 0;

UPDATE public.products SET stock_baseline = GREATEST(stock_baseline, stock);

CREATE OR REPLACE FUNCTION public.maintain_stock_baseline()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.stock_baseline IS DISTINCT FROM OLD.stock_baseline THEN
    RETURN NEW; -- explicit manual override wins
  END IF;
  NEW.stock_baseline := GREATEST(COALESCE(NEW.stock_baseline, 0), COALESCE(NEW.stock, 0));
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS products_stock_baseline ON public.products;
CREATE TRIGGER products_stock_baseline BEFORE INSERT OR UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.maintain_stock_baseline();

-- ============ 3. ORDER REJECTION REASON + NOTIFICATIONS ============
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cancel_reason text;

CREATE OR REPLACE FUNCTION public.notify_order_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _title text; _body text; _code text;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    _code := COALESCE(NEW.order_code, '#'||NEW.order_number);
    IF NEW.status = 'confirmed' THEN
      _title := 'تم اعتماد طلبك ' || _code;
      _body  := 'تم اعتماد طلبك وسيتم البدء في تجهيزه.';
    ELSIF NEW.status = 'cancelled' THEN
      _title := 'تم رفض طلبك ' || _code;
      _body  := COALESCE(NULLIF(trim(NEW.cancel_reason), ''), 'تم رفض الطلب من الإدارة. للاستفسار يرجى التواصل مع المتجر.');
    ELSE
      _title := 'تحديث حالة طلبك ' || _code;
      _body  := 'الحالة الجديدة: ' || CASE NEW.status
        WHEN 'pending' THEN 'تم استلام الطلب'
        WHEN 'reviewing' THEN 'قيد المراجعة'
        WHEN 'preparing' THEN 'جاري التجهيز'
        WHEN 'out_for_delivery' THEN 'خرج للتسليم'
        WHEN 'delivered' THEN 'تم التسليم'
        ELSE NEW.status::text END;
    END IF;
    INSERT INTO public.notifications (audience, user_id, order_id, title, body)
    VALUES ('user', NEW.user_id, NEW.id, _title, _body);
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_order_created()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _customer_name TEXT; _shop_name TEXT;
BEGIN
  SELECT full_name, shop_name INTO _customer_name, _shop_name FROM public.profiles WHERE id = NEW.user_id;

  INSERT INTO public.notifications (audience, user_id, order_id, title, body)
  VALUES ('user', NEW.user_id, NEW.id,
          'تم استلام طلبك ' || COALESCE(NEW.order_code, '#'||NEW.order_number),
          'تم استلام طلبك وجارٍ مراجعته من الإدارة.');

  INSERT INTO public.notifications (audience, order_id, title, body)
  VALUES ('admin', NEW.id, 'طلب وارد',
          'من: ' || COALESCE(_customer_name, 'عميل') || COALESCE(' - ' || _shop_name, '') ||
          ' — ' || COALESCE(NEW.order_code, '#'||NEW.order_number));
  RETURN NEW;
END;
$$;