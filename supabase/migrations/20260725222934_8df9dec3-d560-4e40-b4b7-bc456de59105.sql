
ALTER TABLE public.dev_ai_patches
  ADD COLUMN IF NOT EXISTS files_changes jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS execution_mode text NOT NULL DEFAULT 'patch',
  ADD COLUMN IF NOT EXISTS commit_sha text,
  ADD COLUMN IF NOT EXISTS test_results jsonb;
