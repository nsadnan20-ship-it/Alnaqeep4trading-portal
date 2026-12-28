CREATE TABLE IF NOT EXISTS public.permission_registry (
  permission text PRIMARY KEY,
  label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.permission_registry TO authenticated;
GRANT ALL ON public.permission_registry TO service_role;
ALTER TABLE public.permission_registry ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "staff read permission registry" ON public.permission_registry;
CREATE POLICY "staff read permission registry" ON public.permission_registry
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));

CREATE TABLE IF NOT EXISTS public.role_permissions (
  role public.app_role NOT NULL,
  permission text NOT NULL REFERENCES public.permission_registry(permission) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role, permission)
);
GRANT SELECT ON public.role_permissions TO authenticated;
GRANT ALL ON public.role_permissions TO service_role;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "staff read role permissions" ON public.role_permissions;
CREATE POLICY "staff read role permissions" ON public.role_permissions
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));

INSERT INTO public.permission_registry (permission, label) VALUES
  ('dashboard.view', 'عرض الرئيسية'),
  ('products.view', 'عرض الأصناف'),
  ('products.create', 'إضافة صنف'),
  ('products.edit', 'تعديل صنف'),
  ('products.delete', 'حذف صنف'),
  ('products.export', 'تصدير الأصناف'),
  ('products.import', 'استيراد الأصناف'),
  ('categories.view', 'عرض التصنيفات'),
  ('categories.create', 'إضافة تصنيف'),
  ('categories.edit', 'تعديل تصنيف'),
  ('categories.delete', 'حذف تصنيف'),
  ('prices.edit', 'تعديل الأسعار'),
  ('stock.edit', 'تعديل المخزون'),
  ('stock.sync', 'مزامنة المخزون'),
  ('stock.rollback', 'التراجع عن مزامنة المخزون'),
  ('offers.manage', 'إدارة العروض اليومية'),
  ('orders.view', 'عرض الطلبات'),
  ('orders.manage', 'إدارة الطلبات (اعتماد/رفض)'),
  ('orders.approve', 'اعتماد طلب'),
  ('orders.reject', 'رفض طلب'),
  ('orders.edit', 'تعديل حالة الطلب'),
  ('orders.delete', 'حذف/أرشفة طلب'),
  ('orders.export', 'تصدير الطلبات'),
  ('customers.view', 'عرض العملاء'),
  ('customers.manage', 'إدارة العملاء'),
  ('customers.create', 'إنشاء عميل'),
  ('customers.edit', 'تعديل بيانات عميل'),
  ('customers.approve', 'اعتماد حساب عميل'),
  ('customers.export', 'تصدير العملاء'),
  ('devices.view', 'عرض أجهزة العملاء'),
  ('devices.manage', 'إدارة أجهزة العملاء'),
  ('users.view', 'عرض المستخدمين'),
  ('users.manage', 'إدارة المستخدمين والصلاحيات'),
  ('users.roles.manage', 'إسناد الأدوار'),
  ('invites.view', 'عرض روابط الدعوة'),
  ('invites.manage', 'إدارة روابط الدعوة'),
  ('reports.view', 'عرض التقارير'),
  ('reports.export', 'تصدير التقارير'),
  ('notifications.view', 'عرض الإشعارات'),
  ('notifications.create', 'إرسال إشعار'),
  ('audit.view', 'عرض سجل العمليات'),
  ('audit.export', 'تصدير سجل العمليات'),
  ('errors.view', 'عرض سجل الأخطاء'),
  ('errors.manage', 'معالجة سجل الأخطاء'),
  ('health.view', 'عرض صحة النظام'),
  ('architecture.view', 'عرض توثيق معمارية النظام'),
  ('import.run', 'تشغيل الاستيراد'),
  ('import.rollback', 'التراجع عن الاستيراد'),
  ('import.logs.view', 'عرض سجل الاستيراد'),
  ('images.optimize', 'تحسين الصور'),
  ('settings.view', 'عرض الإعدادات'),
  ('settings.manage', 'إدارة الإعدادات'),
  ('appearance.manage', 'إدارة مظهر التطبيق'),
  ('ai.view', 'عرض لوحة الذكاء الاصطناعي'),
  ('ai.sync', 'مزامنة بيانات الذكاء الاصطناعي'),
  ('ai.reports.view', 'عرض التقارير الذكية'),
  ('ai.reports.export', 'تصدير التقارير الذكية'),
  ('ai.alerts.manage', 'إدارة التنبيهات الذكية'),
  ('ai.tasks.manage', 'إدارة المهام الذكية'),
  ('ai.assistant.use', 'استخدام المساعد الذكي'),
  ('devai.view', 'منصة مساعد المطور'),
  ('devai.propose', 'اقتراح تعديلات برمجية'),
  ('devai.approve', 'اعتماد تعديلات برمجية'),
  ('devai.settings.manage', 'إعدادات منصة المطور'),
  ('onyx.manage', 'إدارة ربط Onyx'),
  ('onyx.rotate', 'تدوير مفتاح Onyx')
ON CONFLICT (permission) DO UPDATE SET label = EXCLUDED.label;

INSERT INTO public.role_permissions (role, permission) VALUES
  ('system_admin'::app_role, 'dashboard.view'),
  ('system_admin'::app_role, 'products.view'),
  ('system_admin'::app_role, 'products.create'),
  ('system_admin'::app_role, 'products.edit'),
  ('system_admin'::app_role, 'products.delete'),
  ('system_admin'::app_role, 'products.export'),
  ('system_admin'::app_role, 'products.import'),
  ('system_admin'::app_role, 'categories.view'),
  ('system_admin'::app_role, 'categories.create'),
  ('system_admin'::app_role, 'categories.edit'),
  ('system_admin'::app_role, 'categories.delete'),
  ('system_admin'::app_role, 'prices.edit'),
  ('system_admin'::app_role, 'stock.edit'),
  ('system_admin'::app_role, 'stock.sync'),
  ('system_admin'::app_role, 'stock.rollback'),
  ('system_admin'::app_role, 'offers.manage'),
  ('system_admin'::app_role, 'orders.view'),
  ('system_admin'::app_role, 'orders.manage'),
  ('system_admin'::app_role, 'orders.approve'),
  ('system_admin'::app_role, 'orders.reject'),
  ('system_admin'::app_role, 'orders.edit'),
  ('system_admin'::app_role, 'orders.delete'),
  ('system_admin'::app_role, 'orders.export'),
  ('system_admin'::app_role, 'customers.view'),
  ('system_admin'::app_role, 'customers.manage'),
  ('system_admin'::app_role, 'customers.create'),
  ('system_admin'::app_role, 'customers.edit'),
  ('system_admin'::app_role, 'customers.approve'),
  ('system_admin'::app_role, 'customers.export'),
  ('system_admin'::app_role, 'devices.view'),
  ('system_admin'::app_role, 'devices.manage'),
  ('system_admin'::app_role, 'users.view'),
  ('system_admin'::app_role, 'users.manage'),
  ('system_admin'::app_role, 'users.roles.manage'),
  ('system_admin'::app_role, 'invites.view'),
  ('system_admin'::app_role, 'invites.manage'),
  ('system_admin'::app_role, 'reports.view'),
  ('system_admin'::app_role, 'reports.export'),
  ('system_admin'::app_role, 'notifications.view'),
  ('system_admin'::app_role, 'notifications.create'),
  ('system_admin'::app_role, 'audit.view'),
  ('system_admin'::app_role, 'audit.export'),
  ('system_admin'::app_role, 'errors.view'),
  ('system_admin'::app_role, 'errors.manage'),
  ('system_admin'::app_role, 'health.view'),
  ('system_admin'::app_role, 'architecture.view'),
  ('system_admin'::app_role, 'import.run'),
  ('system_admin'::app_role, 'import.rollback'),
  ('system_admin'::app_role, 'import.logs.view'),
  ('system_admin'::app_role, 'images.optimize'),
  ('system_admin'::app_role, 'settings.view'),
  ('system_admin'::app_role, 'settings.manage'),
  ('system_admin'::app_role, 'appearance.manage'),
  ('system_admin'::app_role, 'ai.view'),
  ('system_admin'::app_role, 'ai.sync'),
  ('system_admin'::app_role, 'ai.reports.view'),
  ('system_admin'::app_role, 'ai.reports.export'),
  ('system_admin'::app_role, 'ai.alerts.manage'),
  ('system_admin'::app_role, 'ai.tasks.manage'),
  ('system_admin'::app_role, 'ai.assistant.use'),
  ('system_admin'::app_role, 'devai.view'),
  ('system_admin'::app_role, 'devai.propose'),
  ('system_admin'::app_role, 'devai.approve'),
  ('system_admin'::app_role, 'devai.settings.manage'),
  ('system_admin'::app_role, 'onyx.manage'),
  ('system_admin'::app_role, 'onyx.rotate'),
  ('admin'::app_role, 'dashboard.view'),
  ('admin'::app_role, 'products.view'),
  ('admin'::app_role, 'products.create'),
  ('admin'::app_role, 'products.edit'),
  ('admin'::app_role, 'products.delete'),
  ('admin'::app_role, 'products.export'),
  ('admin'::app_role, 'products.import'),
  ('admin'::app_role, 'categories.view'),
  ('admin'::app_role, 'categories.create'),
  ('admin'::app_role, 'categories.edit'),
  ('admin'::app_role, 'categories.delete'),
  ('admin'::app_role, 'prices.edit'),
  ('admin'::app_role, 'stock.edit'),
  ('admin'::app_role, 'stock.sync'),
  ('admin'::app_role, 'stock.rollback'),
  ('admin'::app_role, 'offers.manage'),
  ('admin'::app_role, 'orders.view'),
  ('admin'::app_role, 'orders.manage'),
  ('admin'::app_role, 'orders.approve'),
  ('admin'::app_role, 'orders.reject'),
  ('admin'::app_role, 'orders.edit'),
  ('admin'::app_role, 'orders.delete'),
  ('admin'::app_role, 'orders.export'),
  ('admin'::app_role, 'customers.view'),
  ('admin'::app_role, 'customers.manage'),
  ('admin'::app_role, 'customers.create'),
  ('admin'::app_role, 'customers.edit'),
  ('admin'::app_role, 'customers.approve'),
  ('admin'::app_role, 'customers.export'),
  ('admin'::app_role, 'devices.view'),
  ('admin'::app_role, 'devices.manage'),
  ('admin'::app_role, 'users.view'),
  ('admin'::app_role, 'users.manage'),
  ('admin'::app_role, 'users.roles.manage'),
  ('admin'::app_role, 'invites.view'),
  ('admin'::app_role, 'invites.manage'),
  ('admin'::app_role, 'reports.view'),
  ('admin'::app_role, 'reports.export'),
  ('admin'::app_role, 'notifications.view'),
  ('admin'::app_role, 'notifications.create'),
  ('admin'::app_role, 'audit.view'),
  ('admin'::app_role, 'audit.export'),
  ('admin'::app_role, 'errors.view'),
  ('admin'::app_role, 'errors.manage'),
  ('admin'::app_role, 'health.view'),
  ('admin'::app_role, 'architecture.view'),
  ('admin'::app_role, 'import.run'),
  ('admin'::app_role, 'import.rollback'),
  ('admin'::app_role, 'import.logs.view'),
  ('admin'::app_role, 'images.optimize'),
  ('admin'::app_role, 'settings.view'),
  ('admin'::app_role, 'settings.manage'),
  ('admin'::app_role, 'appearance.manage'),
  ('admin'::app_role, 'ai.view'),
  ('admin'::app_role, 'ai.sync'),
  ('admin'::app_role, 'ai.reports.view'),
  ('admin'::app_role, 'ai.reports.export'),
  ('admin'::app_role, 'ai.alerts.manage'),
  ('admin'::app_role, 'ai.tasks.manage'),
  ('admin'::app_role, 'ai.assistant.use'),
  ('admin'::app_role, 'devai.view'),
  ('admin'::app_role, 'devai.propose'),
  ('admin'::app_role, 'devai.approve'),
  ('admin'::app_role, 'devai.settings.manage'),
  ('admin'::app_role, 'onyx.manage'),
  ('admin'::app_role, 'onyx.rotate'),
  ('manager'::app_role, 'dashboard.view'),
  ('manager'::app_role, 'products.view'),
  ('manager'::app_role, 'products.create'),
  ('manager'::app_role, 'products.edit'),
  ('manager'::app_role, 'products.delete'),
  ('manager'::app_role, 'products.export'),
  ('manager'::app_role, 'products.import'),
  ('manager'::app_role, 'categories.view'),
  ('manager'::app_role, 'categories.create'),
  ('manager'::app_role, 'categories.edit'),
  ('manager'::app_role, 'categories.delete'),
  ('manager'::app_role, 'offers.manage'),
  ('manager'::app_role, 'orders.view'),
  ('manager'::app_role, 'orders.manage'),
  ('manager'::app_role, 'orders.approve'),
  ('manager'::app_role, 'orders.reject'),
  ('manager'::app_role, 'orders.edit'),
  ('manager'::app_role, 'orders.export'),
  ('manager'::app_role, 'customers.view'),
  ('manager'::app_role, 'reports.view'),
  ('manager'::app_role, 'reports.export'),
  ('manager'::app_role, 'notifications.view'),
  ('manager'::app_role, 'health.view'),
  ('manager'::app_role, 'images.optimize'),
  ('warehouse'::app_role, 'dashboard.view'),
  ('warehouse'::app_role, 'products.view'),
  ('warehouse'::app_role, 'products.export'),
  ('warehouse'::app_role, 'categories.view'),
  ('warehouse'::app_role, 'stock.edit'),
  ('warehouse'::app_role, 'stock.sync'),
  ('warehouse'::app_role, 'orders.view'),
  ('warehouse'::app_role, 'customers.view'),
  ('warehouse'::app_role, 'reports.view'),
  ('warehouse'::app_role, 'notifications.view'),
  ('warehouse'::app_role, 'health.view'),
  ('warehouse'::app_role, 'images.optimize'),
  ('accountant'::app_role, 'dashboard.view'),
  ('accountant'::app_role, 'products.view'),
  ('accountant'::app_role, 'products.export'),
  ('accountant'::app_role, 'categories.view'),
  ('accountant'::app_role, 'orders.view'),
  ('accountant'::app_role, 'orders.export'),
  ('accountant'::app_role, 'customers.view'),
  ('accountant'::app_role, 'customers.export'),
  ('accountant'::app_role, 'reports.view'),
  ('accountant'::app_role, 'reports.export'),
  ('accountant'::app_role, 'notifications.view'),
  ('accountant'::app_role, 'health.view'),
  ('accountant'::app_role, 'images.optimize'),
  ('customer_manager'::app_role, 'dashboard.view'),
  ('customer_manager'::app_role, 'customers.view'),
  ('customer_manager'::app_role, 'customers.manage'),
  ('customer_manager'::app_role, 'customers.create'),
  ('customer_manager'::app_role, 'customers.edit'),
  ('customer_manager'::app_role, 'customers.approve'),
  ('customer_manager'::app_role, 'customers.export'),
  ('customer_manager'::app_role, 'devices.view'),
  ('customer_manager'::app_role, 'devices.manage'),
  ('customer_manager'::app_role, 'users.view'),
  ('customer_manager'::app_role, 'users.manage')
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.has_permission(_uid uuid, _perm text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public','pg_temp' AS $fn$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.role_permissions rp ON rp.role = ur.role
    WHERE ur.user_id = _uid AND rp.permission = _perm
  )
$fn$;

CREATE OR REPLACE FUNCTION public.my_permissions()
RETURNS SETOF text LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public','pg_temp' AS $fn$
  SELECT DISTINCT rp.permission
  FROM public.user_roles ur
  JOIN public.role_permissions rp ON rp.role = ur.role
  WHERE ur.user_id = auth.uid()
$fn$;

CREATE OR REPLACE FUNCTION public.require_permission(_perm text, _context text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public','pg_temp' AS $fn$
DECLARE _uid uuid := auth.uid(); _ok boolean;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.permission_registry WHERE permission = _perm) THEN
    RAISE EXCEPTION 'unknown_permission: %', _perm;
  END IF;
  IF _uid IS NULL THEN
    INSERT INTO public.security_rate_events (channel, subject, reason)
    VALUES ('rbac', NULL, 'denied:' || _perm);
    RAISE EXCEPTION 'unauthorized';
  END IF;
  SELECT public.has_permission(_uid, _perm) INTO _ok;
  IF NOT _ok THEN
    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, meta)
    VALUES (_uid, 'permission_denied', 'permission', _perm,
            jsonb_build_object('context', _context));
    INSERT INTO public.security_rate_events (channel, subject, reason)
    VALUES ('rbac', _uid::text, 'denied:' || _perm);
    RAISE EXCEPTION 'forbidden_permission: %', _perm;
  END IF;
  RETURN true;
END; $fn$;

REVOKE EXECUTE ON FUNCTION public.has_permission(uuid, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.my_permissions() FROM anon;
REVOKE EXECUTE ON FUNCTION public.require_permission(text, text) FROM anon;