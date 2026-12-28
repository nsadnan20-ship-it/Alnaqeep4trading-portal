ALTER TABLE public.admin_settings_private
  ADD COLUMN IF NOT EXISTS system_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS backup_frequency_hours integer NOT NULL DEFAULT 24,
  ADD COLUMN IF NOT EXISTS backup_max_points integer NOT NULL DEFAULT 10;

INSERT INTO public.admin_settings_private (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

UPDATE public.admin_settings_private p
SET system_config = COALESCE(s.system_config, '{}'::jsonb),
    backup_frequency_hours = COALESCE(s.backup_frequency_hours, 24),
    backup_max_points = COALESCE(s.backup_max_points, 10)
FROM public.admin_settings s
WHERE s.id = 1 AND p.id = 1;

ALTER TABLE public.admin_settings
  DROP COLUMN IF EXISTS system_config,
  DROP COLUMN IF EXISTS backup_frequency_hours,
  DROP COLUMN IF EXISTS backup_max_points;