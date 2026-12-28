INSERT INTO public.permission_registry (permission, label) VALUES
  ('ai.executive.view', 'عرض المؤشرات التنفيذية الذكية'),
  ('ai.quality.view', 'عرض جودة بيانات الذكاء الاصطناعي'),
  ('ai.sync.preview', 'معاينة مزامنة المخزون قبل التطبيق'),
  ('ai.sync.execute', 'تنفيذ مزامنة المخزون بعد الاعتماد'),
  ('ai.sync.rollback', 'التراجع عن مزامنة المخزون'),
  ('onyx.view', 'عرض تكامل Onyx'),
  ('onyx.health.view', 'عرض حالة صحة تكامل Onyx'),
  ('onyx.logs.view', 'عرض سجل مزامنة Onyx'),
  ('onyx.reconcile.view', 'عرض تقرير مطابقة Onyx')
ON CONFLICT (permission) DO NOTHING;

INSERT INTO public.role_permissions (role, permission)
SELECT r.role, p.permission
FROM (VALUES ('admin'::app_role), ('system_admin'::app_role)) AS r(role)
CROSS JOIN (VALUES
  ('ai.executive.view'), ('ai.quality.view'),
  ('ai.sync.preview'), ('ai.sync.execute'), ('ai.sync.rollback'),
  ('onyx.view'), ('onyx.health.view'), ('onyx.logs.view'), ('onyx.reconcile.view')
) AS p(permission)
ON CONFLICT DO NOTHING;