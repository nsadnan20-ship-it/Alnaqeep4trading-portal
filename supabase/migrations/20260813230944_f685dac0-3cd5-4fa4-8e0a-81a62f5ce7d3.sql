DROP VIEW IF EXISTS public.app_settings_public;

CREATE TABLE IF NOT EXISTS public.admin_settings_private (
  id integer PRIMARY KEY DEFAULT 1,
  subscription_owner_name text,
  subscription_owner_email text,
  workspace_name text,
  subscription_plan text
);

GRANT SELECT, INSERT, UPDATE ON public.admin_settings_private TO authenticated;
GRANT ALL ON public.admin_settings_private TO service_role;

ALTER TABLE public.admin_settings_private ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "private settings admin only" ON public.admin_settings_private;
CREATE POLICY "private settings admin only"
ON public.admin_settings_private
FOR ALL
TO authenticated
USING (public.is_admin_any(auth.uid()))
WITH CHECK (public.is_admin_any(auth.uid()));

INSERT INTO public.admin_settings_private (id, subscription_owner_name, subscription_owner_email, workspace_name, subscription_plan)
SELECT 1, subscription_owner_name, subscription_owner_email, workspace_name, subscription_plan
FROM public.admin_settings WHERE id = 1
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.admin_settings
  DROP COLUMN IF EXISTS subscription_owner_name,
  DROP COLUMN IF EXISTS subscription_owner_email,
  DROP COLUMN IF EXISTS workspace_name,
  DROP COLUMN IF EXISTS subscription_plan;

DROP POLICY IF EXISTS "staff read settings" ON public.admin_settings;
DROP POLICY IF EXISTS "auth read settings" ON public.admin_settings;
CREATE POLICY "auth read settings"
ON public.admin_settings
FOR SELECT
TO authenticated
USING (true);