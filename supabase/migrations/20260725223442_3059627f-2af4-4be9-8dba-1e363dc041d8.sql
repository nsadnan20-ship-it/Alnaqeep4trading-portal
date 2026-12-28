
ALTER TABLE public.dev_ai_patches
  ADD COLUMN IF NOT EXISTS safety_report jsonb,
  ADD COLUMN IF NOT EXISTS preflight_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS preflight_at timestamptz;
