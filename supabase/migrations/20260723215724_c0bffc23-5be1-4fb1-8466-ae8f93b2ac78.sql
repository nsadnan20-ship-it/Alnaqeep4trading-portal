
-- ===== Phase 2: Refined RLS + Roles =====

-- Helper: can manage catalog (categories/products/offers) — admin, system_admin, manager
CREATE OR REPLACE FUNCTION public.can_manage_catalog(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles
    WHERE user_id = _uid AND role IN ('admin','system_admin','manager'))
$$;

-- Helper: can manage orders (admin/system_admin/manager/accountant)
CREATE OR REPLACE FUNCTION public.can_manage_orders(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles
    WHERE user_id = _uid AND role IN ('admin','system_admin','manager','accountant'))
$$;

-- Helper: is admin OR system_admin
CREATE OR REPLACE FUNCTION public.is_admin_any(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles
    WHERE user_id = _uid AND role IN ('admin','system_admin'))
$$;

-- ============ categories ============
DROP POLICY IF EXISTS "admin write categories" ON public.categories;
CREATE POLICY "catalog manage categories" ON public.categories
  FOR ALL TO authenticated
  USING (public.can_manage_catalog(auth.uid()))
  WITH CHECK (public.can_manage_catalog(auth.uid()));

-- ============ products ============
DROP POLICY IF EXISTS "admin write products" ON public.products;
CREATE POLICY "catalog manage products" ON public.products
  FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_catalog(auth.uid()));
CREATE POLICY "catalog update products" ON public.products
  FOR UPDATE TO authenticated
  USING (public.can_manage_catalog(auth.uid()) OR public.can_edit_stock(auth.uid()))
  WITH CHECK (public.can_manage_catalog(auth.uid()) OR public.can_edit_stock(auth.uid()));
CREATE POLICY "catalog delete products" ON public.products
  FOR DELETE TO authenticated
  USING (public.is_admin_any(auth.uid()));

-- ============ product_prices ============
DROP POLICY IF EXISTS "admin write prices" ON public.product_prices;
CREATE POLICY "prices manage" ON public.product_prices
  FOR ALL TO authenticated
  USING (public.can_edit_prices(auth.uid()))
  WITH CHECK (public.can_edit_prices(auth.uid()));

-- ============ offer_items ============
DROP POLICY IF EXISTS "offer_items admin write" ON public.offer_items;
CREATE POLICY "offer_items manage" ON public.offer_items
  FOR ALL TO authenticated
  USING (public.can_manage_catalog(auth.uid()))
  WITH CHECK (public.can_manage_catalog(auth.uid()));

-- ============ orders ============
DROP POLICY IF EXISTS "admin orders update" ON public.orders;
DROP POLICY IF EXISTS "admin orders delete" ON public.orders;
DROP POLICY IF EXISTS "own orders read" ON public.orders;
CREATE POLICY "orders read own or staff" ON public.orders
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_staff(auth.uid()));
CREATE POLICY "orders staff update" ON public.orders
  FOR UPDATE TO authenticated
  USING (public.can_manage_orders(auth.uid()))
  WITH CHECK (public.can_manage_orders(auth.uid()));
CREATE POLICY "orders admin delete" ON public.orders
  FOR DELETE TO authenticated
  USING (public.is_admin_any(auth.uid()));

-- ============ order_items ============
DROP POLICY IF EXISTS "admin manage order items" ON public.order_items;
DROP POLICY IF EXISTS "read own order items" ON public.order_items;
CREATE POLICY "order_items read own or staff" ON public.order_items
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o
    WHERE o.id = order_items.order_id AND (o.user_id = auth.uid() OR public.is_staff(auth.uid()))));
CREATE POLICY "order_items staff manage" ON public.order_items
  FOR ALL TO authenticated
  USING (public.can_manage_orders(auth.uid()))
  WITH CHECK (public.can_manage_orders(auth.uid()));

-- ============ order_status_history ============
DROP POLICY IF EXISTS "admin insert timeline" ON public.order_status_history;
DROP POLICY IF EXISTS "read own order timeline" ON public.order_status_history;
CREATE POLICY "timeline read own or staff" ON public.order_status_history
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o
    WHERE o.id = order_status_history.order_id AND (o.user_id = auth.uid() OR public.is_staff(auth.uid()))));
CREATE POLICY "timeline insert staff or owner" ON public.order_status_history
  FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_orders(auth.uid()) OR EXISTS (
    SELECT 1 FROM public.orders o WHERE o.id = order_status_history.order_id AND o.user_id = auth.uid()));

-- ============ notifications ============
DROP POLICY IF EXISTS "notif admin insert" ON public.notifications;
DROP POLICY IF EXISTS "notif admin delete" ON public.notifications;
DROP POLICY IF EXISTS "notif read own or broadcast" ON public.notifications;
DROP POLICY IF EXISTS "notif update read own" ON public.notifications;
CREATE POLICY "notif read own or staff" ON public.notifications
  FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid())
    OR (audience = 'user' AND user_id = auth.uid())
    OR audience = 'broadcast'
    OR (audience = 'tier' AND tier = public.current_user_tier()));
CREATE POLICY "notif staff insert" ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (public.is_staff(auth.uid()));
CREATE POLICY "notif update own or staff" ON public.notifications
  FOR UPDATE TO authenticated
  USING ((audience = 'user' AND user_id = auth.uid()) OR public.is_staff(auth.uid()));
CREATE POLICY "notif admin delete" ON public.notifications
  FOR DELETE TO authenticated
  USING (public.is_admin_any(auth.uid()));

-- ============ profiles ============
DROP POLICY IF EXISTS "own profile read" ON public.profiles;
DROP POLICY IF EXISTS "own profile update" ON public.profiles;
DROP POLICY IF EXISTS "admin profile delete" ON public.profiles;
CREATE POLICY "profiles read own or staff" ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.is_staff(auth.uid()));
CREATE POLICY "profiles update own or admin" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id OR public.is_admin_any(auth.uid()))
  WITH CHECK (auth.uid() = id OR public.is_admin_any(auth.uid()));
CREATE POLICY "profiles delete admin" ON public.profiles
  FOR DELETE TO authenticated
  USING (public.is_admin_any(auth.uid()));

-- ============ user_roles ============
DROP POLICY IF EXISTS "admin manage roles" ON public.user_roles;
CREATE POLICY "user_roles admin manage" ON public.user_roles
  FOR ALL TO authenticated
  USING (public.is_admin_any(auth.uid()))
  WITH CHECK (public.is_admin_any(auth.uid()));

-- Trigger: only system_admin may grant/revoke the system_admin role
CREATE OR REPLACE FUNCTION public.guard_system_admin_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.role = 'system_admin'
     AND NOT public.is_system_admin(auth.uid()) THEN
    RAISE EXCEPTION 'only_system_admin_can_assign_system_admin';
  END IF;
  IF TG_OP = 'DELETE' AND OLD.role = 'system_admin'
     AND NOT public.is_system_admin(auth.uid()) THEN
    RAISE EXCEPTION 'only_system_admin_can_revoke_system_admin';
  END IF;
  IF TG_OP = 'UPDATE' AND (OLD.role = 'system_admin' OR NEW.role = 'system_admin')
     AND NOT public.is_system_admin(auth.uid()) THEN
    RAISE EXCEPTION 'only_system_admin_can_modify_system_admin';
  END IF;
  RETURN COALESCE(NEW, OLD);
END; $$;

DROP TRIGGER IF EXISTS trg_guard_system_admin ON public.user_roles;
CREATE TRIGGER trg_guard_system_admin
BEFORE INSERT OR UPDATE OR DELETE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.guard_system_admin_role();

-- ============ password_reset_requests ============
DROP POLICY IF EXISTS "admin read resets" ON public.password_reset_requests;
DROP POLICY IF EXISTS "admin update resets" ON public.password_reset_requests;
CREATE POLICY "resets staff read" ON public.password_reset_requests
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "resets admin update" ON public.password_reset_requests
  FOR UPDATE TO authenticated
  USING (public.is_admin_any(auth.uid()))
  WITH CHECK (public.is_admin_any(auth.uid()));

-- ============ audit_logs ============
DROP POLICY IF EXISTS "audit read admin" ON public.audit_logs;
CREATE POLICY "audit read admin" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_admin_any(auth.uid()));

-- ============ admin_settings ============
DROP POLICY IF EXISTS "admin write settings" ON public.admin_settings;
CREATE POLICY "settings admin write" ON public.admin_settings
  FOR ALL TO authenticated
  USING (public.is_admin_any(auth.uid()))
  WITH CHECK (public.is_admin_any(auth.uid()));
