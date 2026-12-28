ALTER TABLE public.admin_settings
  ADD COLUMN IF NOT EXISTS system_config jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS public.platform_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  name text NOT NULL,
  description text,
  erp_source text NOT NULL DEFAULT 'onyx',
  kind text NOT NULL DEFAULT 'import',
  target_table text NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  columns jsonb NOT NULL DEFAULT '[]'::jsonb,
  options jsonb NOT NULL DEFAULT '{}'::jsonb,
  changelog text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (template_key, version)
);

GRANT SELECT ON public.platform_templates TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.platform_templates TO authenticated;
GRANT ALL ON public.platform_templates TO service_role;

ALTER TABLE public.platform_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "platform_templates_select" ON public.platform_templates;
CREATE POLICY "platform_templates_select" ON public.platform_templates
  FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()));

DROP POLICY IF EXISTS "platform_templates_write" ON public.platform_templates;
CREATE POLICY "platform_templates_write" ON public.platform_templates
  FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(), 'templates.manage'))
  WITH CHECK (public.has_permission(auth.uid(), 'templates.manage'));

DROP TRIGGER IF EXISTS platform_templates_updated_at ON public.platform_templates;
CREATE TRIGGER platform_templates_updated_at
  BEFORE UPDATE ON public.platform_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

INSERT INTO public.permission_registry (permission, label) VALUES
  ('datacenter.view', 'عرض مركز البيانات الموحّد'),
  ('templates.view', 'عرض قوالب الاستيراد والتصدير'),
  ('templates.manage', 'إدارة قوالب الاستيراد والتصدير'),
  ('import.policy.manage', 'إدارة سياسات التكرار'),
  ('import.quality.view', 'عرض تقارير جودة البيانات'),
  ('ai.platform.view', 'عرض منصة الذكاء الاصطناعي'),
  ('ai.prompts.manage', 'إدارة مكتبة الأوامر'),
  ('ai.models.manage', 'إدارة النماذج'),
  ('ai.settings.manage', 'إعدادات الذكاء الاصطناعي'),
  ('ai.audit.view', 'سجل تدقيق الذكاء الاصطناعي'),
  ('ai.insights.view', 'التوصيات والتنبؤات الذكية')
ON CONFLICT (permission) DO NOTHING;

INSERT INTO public.role_permissions (role, permission)
SELECT r.role, p.permission
FROM (VALUES ('admin'::app_role), ('system_admin'::app_role)) AS r(role)
CROSS JOIN (VALUES
  ('datacenter.view'), ('templates.view'), ('templates.manage'),
  ('import.policy.manage'), ('import.quality.view'),
  ('ai.platform.view'), ('ai.prompts.manage'), ('ai.models.manage'),
  ('ai.settings.manage'), ('ai.audit.view'), ('ai.insights.view')
) AS p(permission)
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role, permission)
SELECT 'manager'::app_role, p.permission
FROM (VALUES ('datacenter.view'), ('templates.view'), ('import.quality.view'), ('ai.insights.view')) AS p(permission)
ON CONFLICT DO NOTHING;