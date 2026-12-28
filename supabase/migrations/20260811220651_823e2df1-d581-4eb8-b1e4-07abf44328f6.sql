-- 1) تتبع تعديلات الإدارة على أصناف الطلب + البيان الكلي
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS items_modified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS statement text;

CREATE OR REPLACE FUNCTION public.mark_order_items_modified()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _order uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    _order := OLD.order_id;
  ELSE
    _order := NEW.order_id;
    IF COALESCE(NEW.approved_quantity, NEW.quantity) = COALESCE(OLD.approved_quantity, OLD.quantity)
       AND NEW.unit_price = OLD.unit_price THEN
      RETURN NEW;
    END IF;
  END IF;
  UPDATE public.orders SET items_modified = true WHERE id = _order;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_order_items_modified ON public.order_items;
CREATE TRIGGER trg_order_items_modified
AFTER UPDATE OR DELETE ON public.order_items
FOR EACH ROW EXECUTE FUNCTION public.mark_order_items_modified();

-- 2) جلسة واحدة نشطة لكل حساب
CREATE TABLE IF NOT EXISTS public.active_sessions (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  session_key text NOT NULL,
  device_label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.active_sessions TO authenticated;
GRANT ALL ON public.active_sessions TO service_role;

ALTER TABLE public.active_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read own active session" ON public.active_sessions;
CREATE POLICY "read own active session" ON public.active_sessions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.claim_active_session(_session_key text, _device_label text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RETURN 'no_session'; END IF;
  INSERT INTO public.active_sessions (user_id, session_key, device_label)
  VALUES (_uid, _session_key, _device_label)
  ON CONFLICT (user_id) DO UPDATE
    SET session_key = EXCLUDED.session_key,
        device_label = EXCLUDED.device_label,
        updated_at = now();
  RETURN 'ok';
END;
$$;

REVOKE ALL ON FUNCTION public.claim_active_session(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.claim_active_session(text, text) TO authenticated;