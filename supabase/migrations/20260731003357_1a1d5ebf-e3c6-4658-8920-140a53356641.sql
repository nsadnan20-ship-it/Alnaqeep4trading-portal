ALTER TABLE public.admin_settings
  ADD COLUMN IF NOT EXISTS theme_preset text NOT NULL DEFAULT 'current',
  ADD COLUMN IF NOT EXISTS theme_custom jsonb;