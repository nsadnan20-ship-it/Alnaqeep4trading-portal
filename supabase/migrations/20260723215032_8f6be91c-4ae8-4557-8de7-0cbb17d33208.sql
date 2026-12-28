
-- =========================================
-- 1) توسعة audit_logs
-- =========================================
ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS old_value JSONB,
  ADD COLUMN IF NOT EXISTS new_value JSONB,
  ADD COLUMN IF NOT EXISTS ip_address TEXT,
  ADD COLUMN IF NOT EXISTS user_agent TEXT;

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs (entity, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs (actor_id);

-- =========================================
-- 2) دوال الأدوار
-- =========================================
CREATE OR REPLACE FUNCTION public.is_system_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'system_admin') $$;

CREATE OR REPLACE FUNCTION public.is_staff(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id
      AND role IN ('admin','system_admin','manager','warehouse','accountant')) $$;

CREATE OR REPLACE FUNCTION public.can_edit_prices(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id
      AND role IN ('admin','system_admin')) $$;

CREATE OR REPLACE FUNCTION public.can_edit_stock(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id
      AND role IN ('admin','system_admin','warehouse')) $$;

-- =========================================
-- 3) دالة تريغر عامة لتسجيل التغييرات
-- =========================================
CREATE OR REPLACE FUNCTION public.audit_trigger_fn()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _actor uuid := auth.uid();
  _actor_name text;
  _entity text := TG_ARGV[0];
  _entity_id text;
  _action text;
  _old jsonb;
  _new jsonb;
BEGIN
  IF _actor IS NOT NULL THEN
    SELECT full_name INTO _actor_name FROM public.profiles WHERE id = _actor;
  END IF;

  IF TG_OP = 'INSERT' THEN
    _action := 'create'; _new := to_jsonb(NEW); _entity_id := (NEW.id)::text;
  ELSIF TG_OP = 'UPDATE' THEN
    _action := 'update'; _old := to_jsonb(OLD); _new := to_jsonb(NEW); _entity_id := (NEW.id)::text;
    -- تجاهل التحديثات التي لم تُغيّر أي شيء فعلياً
    IF _old = _new THEN RETURN NEW; END IF;
  ELSIF TG_OP = 'DELETE' THEN
    _action := 'delete'; _old := to_jsonb(OLD); _entity_id := (OLD.id)::text;
  END IF;

  INSERT INTO public.audit_logs (actor_id, actor_name, action, entity, entity_id, old_value, new_value)
  VALUES (_actor, _actor_name, _action, _entity, _entity_id, _old, _new);

  RETURN COALESCE(NEW, OLD);
END; $$;

-- =========================================
-- 4) تريغرز على الجداول الحساسة
-- =========================================
DROP TRIGGER IF EXISTS trg_audit_products ON public.products;
CREATE TRIGGER trg_audit_products AFTER INSERT OR UPDATE OR DELETE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn('product');

DROP TRIGGER IF EXISTS trg_audit_product_prices ON public.product_prices;
CREATE TRIGGER trg_audit_product_prices AFTER INSERT OR UPDATE OR DELETE ON public.product_prices
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn('price');

DROP TRIGGER IF EXISTS trg_audit_categories ON public.categories;
CREATE TRIGGER trg_audit_categories AFTER INSERT OR UPDATE OR DELETE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn('category');

DROP TRIGGER IF EXISTS trg_audit_user_roles ON public.user_roles;
CREATE TRIGGER trg_audit_user_roles AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn('user_role');

DROP TRIGGER IF EXISTS trg_audit_orders ON public.orders;
CREATE TRIGGER trg_audit_orders AFTER UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn('order');

-- =========================================
-- 5) جدول error_logs
-- =========================================
CREATE TABLE IF NOT EXISTS public.error_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  level TEXT NOT NULL DEFAULT 'error',
  source TEXT NOT NULL DEFAULT 'client',
  message TEXT NOT NULL,
  stack TEXT,
  url TEXT,
  user_agent TEXT,
  meta JSONB,
  resolved BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.error_logs TO authenticated;
GRANT INSERT ON public.error_logs TO anon;
GRANT ALL ON public.error_logs TO service_role;

ALTER TABLE public.error_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone_can_report_errors" ON public.error_logs;
CREATE POLICY "anyone_can_report_errors" ON public.error_logs
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "staff_can_read_errors" ON public.error_logs;
CREATE POLICY "staff_can_read_errors" ON public.error_logs
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));

DROP POLICY IF EXISTS "admins_can_update_errors" ON public.error_logs;
CREATE POLICY "admins_can_update_errors" ON public.error_logs
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'admin') OR public.is_system_admin(auth.uid()));

DROP POLICY IF EXISTS "system_admin_can_delete_errors" ON public.error_logs;
CREATE POLICY "system_admin_can_delete_errors" ON public.error_logs
  FOR DELETE TO authenticated USING (public.is_system_admin(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_error_logs_created_at ON public.error_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_error_logs_resolved ON public.error_logs (resolved, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_error_logs_level ON public.error_logs (level);
