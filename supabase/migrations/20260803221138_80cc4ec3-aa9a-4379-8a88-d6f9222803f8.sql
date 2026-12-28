-- 1) قواعد التسعير
CREATE TABLE public.pricing_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL CHECK (scope IN ('product','unit','category','default')),
  product_id uuid REFERENCES public.products(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.categories(id) ON DELETE CASCADE,
  unit text,
  tier customer_tier NOT NULL,
  basis text NOT NULL DEFAULT 'base' CHECK (basis IN ('base','cost','current')),
  mode text NOT NULL DEFAULT 'markup_percent' CHECK (mode IN ('markup_percent','margin_percent','fixed','delta')),
  value numeric NOT NULL DEFAULT 0,
  rounding numeric NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pricing_rules TO authenticated;
GRANT ALL ON public.pricing_rules TO service_role;
ALTER TABLE public.pricing_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read pricing rules" ON public.pricing_rules FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "price editors manage pricing rules" ON public.pricing_rules FOR ALL TO authenticated
  USING (public.can_edit_prices(auth.uid())) WITH CHECK (public.can_edit_prices(auth.uid()));
CREATE TRIGGER pricing_rules_updated_at BEFORE UPDATE ON public.pricing_rules
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 2) سجل تغييرات الأسعار
CREATE TABLE public.price_change_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  tier customer_tier NOT NULL,
  old_price numeric,
  new_price numeric NOT NULL,
  source text NOT NULL DEFAULT 'manual',
  rule_id uuid REFERENCES public.pricing_rules(id) ON DELETE SET NULL,
  batch_id uuid,
  reason text,
  changed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.price_change_log TO authenticated;
GRANT ALL ON public.price_change_log TO service_role;
ALTER TABLE public.price_change_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read price log" ON public.price_change_log FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "price editors write price log" ON public.price_change_log FOR INSERT TO authenticated WITH CHECK (public.can_edit_prices(auth.uid()));
CREATE INDEX price_change_log_product_idx ON public.price_change_log(product_id, created_at DESC);

-- 3) قفل السعر اليدوي
ALTER TABLE public.product_prices
  ADD COLUMN IF NOT EXISTS is_locked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS locked_by uuid,
  ADD COLUMN IF NOT EXISTS locked_at timestamptz;

CREATE OR REPLACE FUNCTION public.protect_locked_prices()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.is_locked AND NEW.is_locked AND NEW.price IS DISTINCT FROM OLD.price THEN
    NEW.price := OLD.price;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER product_prices_protect_locked BEFORE UPDATE ON public.product_prices
  FOR EACH ROW EXECUTE FUNCTION public.protect_locked_prices();

-- 4) تتبع الطلبات الجديدة (وصول/قراءة)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS received_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS admin_read_at timestamptz,
  ADD COLUMN IF NOT EXISTS admin_read_by uuid;
UPDATE public.orders SET received_at = created_at WHERE received_at IS DISTINCT FROM created_at;
CREATE INDEX IF NOT EXISTS orders_unread_idx ON public.orders(admin_read_at, created_at DESC);

-- 5) صلاحيات التسعير
INSERT INTO public.permission_registry(permission, label) VALUES
  ('pricing.rules.view','عرض قواعد التسعير'),
  ('pricing.rules.manage','إدارة قواعد التسعير'),
  ('pricing.preview','معاينة نتائج التسعير'),
  ('pricing.apply','اعتماد وتطبيق التسعير'),
  ('pricing.lock','قفل/فك قفل السعر اليدوي'),
  ('pricing.log.view','عرض سجل تغييرات الأسعار')
ON CONFLICT (permission) DO NOTHING;

-- ربط الصلاحيات بالأدوار
INSERT INTO public.role_permissions(role, permission)
SELECT 'system_admin'::app_role, permission FROM public.permission_registry
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions(role, permission)
SELECT 'admin'::app_role, permission FROM public.permission_registry
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions(role, permission)
SELECT 'accountant'::app_role, p FROM unnest(ARRAY[
  'pricing.rules.view','pricing.preview','pricing.log.view'
]) AS p
WHERE EXISTS (SELECT 1 FROM public.permission_registry r WHERE r.permission = p)
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions(role, permission)
SELECT 'sales'::app_role, p FROM unnest(ARRAY[
  'dashboard.view','orders.view','orders.manage','orders.approve','orders.reject','orders.edit',
  'customers.view','customers.manage','customers.create','customers.edit','customers.approve',
  'products.view','categories.view','notifications.view','notifications.create','reports.view',
  'pricing.rules.view','pricing.preview'
]) AS p
WHERE EXISTS (SELECT 1 FROM public.permission_registry r WHERE r.permission = p)
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions(role, permission)
SELECT 'warehouse'::app_role, p FROM unnest(ARRAY[
  'pricing.rules.view'
]) AS p
WHERE EXISTS (SELECT 1 FROM public.permission_registry r WHERE r.permission = p)
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions(role, permission)
SELECT 'developer'::app_role, p FROM unnest(ARRAY[
  'dashboard.view','devai.view','devai.propose','devai.settings.manage',
  'architecture.view','errors.view','errors.manage','health.view','audit.view',
  'ai.view','pricing.rules.view','pricing.log.view'
]) AS p
WHERE EXISTS (SELECT 1 FROM public.permission_registry r WHERE r.permission = p)
ON CONFLICT DO NOTHING;