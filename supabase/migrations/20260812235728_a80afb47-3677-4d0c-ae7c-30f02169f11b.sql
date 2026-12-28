CREATE TABLE IF NOT EXISTS public.password_fingerprints (
  fingerprint text PRIMARY KEY,
  subject text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.password_fingerprints TO service_role;

ALTER TABLE public.password_fingerprints ENABLE ROW LEVEL SECURITY;

CREATE POLICY "no direct client access to password fingerprints"
  ON public.password_fingerprints
  FOR SELECT
  TO authenticated
  USING (false);

CREATE TRIGGER trg_password_fingerprints_updated_at
  BEFORE UPDATE ON public.password_fingerprints
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();