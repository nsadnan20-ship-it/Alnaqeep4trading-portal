ALTER TABLE public.admin_settings
  ADD COLUMN IF NOT EXISTS subscription_owner_name text,
  ADD COLUMN IF NOT EXISTS subscription_owner_email text,
  ADD COLUMN IF NOT EXISTS workspace_name text,
  ADD COLUMN IF NOT EXISTS subscription_plan text;

CREATE TABLE IF NOT EXISTS public.ownership_changes (
  id uuid primary key default gen_random_uuid(),
  changed_at timestamptz not null default now(),
  change_type text not null,
  from_owner text,
  to_owner text,
  note text,
  created_by uuid references auth.users(id) on delete set null
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ownership_changes TO authenticated;
GRANT ALL ON public.ownership_changes TO service_role;

ALTER TABLE public.ownership_changes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admins read ownership changes" ON public.ownership_changes;
CREATE POLICY "admins read ownership changes" ON public.ownership_changes
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'system_admin'));

DROP POLICY IF EXISTS "admins write ownership changes" ON public.ownership_changes;
CREATE POLICY "admins write ownership changes" ON public.ownership_changes
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'system_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'system_admin'));

CREATE INDEX IF NOT EXISTS ownership_changes_changed_at_idx ON public.ownership_changes (changed_at DESC);