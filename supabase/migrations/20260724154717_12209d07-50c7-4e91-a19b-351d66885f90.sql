
-- 1) profiles insert
DROP POLICY IF EXISTS "own profile insert" ON public.profiles;
CREATE POLICY "own profile insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

-- 2) orders insert
DROP POLICY IF EXISTS "own orders insert" ON public.orders;
CREATE POLICY "own orders insert" ON public.orders FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- 3) order_items insert
DROP POLICY IF EXISTS "insert own order items" ON public.order_items;
CREATE POLICY "insert own order items" ON public.order_items FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_items.order_id AND o.user_id = auth.uid()));

-- 4) login_history
DROP POLICY IF EXISTS "insert own login" ON public.login_history;
CREATE POLICY "insert own login" ON public.login_history FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own login history" ON public.login_history;
CREATE POLICY "own login history" ON public.login_history FOR SELECT TO authenticated
  USING ((auth.uid() = user_id) OR public.has_role(auth.uid(), 'admin'::app_role));

-- 5) user_roles
DROP POLICY IF EXISTS "read own roles" ON public.user_roles;
CREATE POLICY "read own roles" ON public.user_roles FOR SELECT TO authenticated
  USING ((auth.uid() = user_id) OR public.has_role(auth.uid(), 'admin'::app_role));

-- 6) admin_settings
DROP POLICY IF EXISTS "auth read settings" ON public.admin_settings;
CREATE POLICY "auth read settings" ON public.admin_settings FOR SELECT TO authenticated USING (true);

-- 7) categories
DROP POLICY IF EXISTS "auth read categories" ON public.categories;
CREATE POLICY "auth read categories" ON public.categories FOR SELECT TO authenticated USING (true);

-- 8) products
DROP POLICY IF EXISTS "auth read products" ON public.products;
CREATE POLICY "auth read products" ON public.products FOR SELECT TO authenticated USING (true);

-- 9) product_prices
DROP POLICY IF EXISTS "user reads own tier price" ON public.product_prices;
CREATE POLICY "user reads own tier price" ON public.product_prices FOR SELECT TO authenticated
  USING ((tier = public.current_user_tier()) OR public.has_role(auth.uid(), 'admin'::app_role));

-- 10) offer_items — auth only
DROP POLICY IF EXISTS "offer_items read" ON public.offer_items;
CREATE POLICY "offer_items read" ON public.offer_items FOR SELECT TO authenticated USING (true);

-- 11) password_reset_requests — add validation + basic rate limit
DROP POLICY IF EXISTS "anyone can request reset" ON public.password_reset_requests;
CREATE POLICY "anyone can request reset" ON public.password_reset_requests FOR INSERT TO anon, authenticated
  WITH CHECK (
    phone ~ '^[0-9+]{7,20}$'
    AND (
      SELECT count(*) FROM public.password_reset_requests r
      WHERE r.phone = password_reset_requests.phone
        AND r.created_at > now() - interval '1 hour'
    ) < 5
  );

-- 12) error_logs — authenticated only, keep permissive insert but scope role
DROP POLICY IF EXISTS "anyone_can_report_errors" ON public.error_logs;
CREATE POLICY "authenticated_can_report_errors" ON public.error_logs FOR INSERT TO authenticated WITH CHECK (true);
