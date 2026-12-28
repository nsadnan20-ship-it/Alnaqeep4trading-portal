
-- Onyx Integration: isolated tables only. No changes to existing tables/functions/policies.

CREATE TABLE public.onyx_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enabled BOOLEAN NOT NULL DEFAULT false,
  api_key_hash TEXT,
  last_rotated_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.onyx_config TO authenticated;
GRANT ALL ON public.onyx_config TO service_role;
ALTER TABLE public.onyx_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage onyx_config" ON public.onyx_config
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.onyx_sync_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset TEXT NOT NULL,        -- products | stock | sales | customers
  status TEXT NOT NULL,          -- success | failed | rejected
  rows_received INT DEFAULT 0,
  rows_written INT DEFAULT 0,
  source_ip TEXT,
  error_message TEXT,
  meta JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.onyx_sync_log TO authenticated;
GRANT ALL ON public.onyx_sync_log TO service_role;
ALTER TABLE public.onyx_sync_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view onyx_sync_log" ON public.onyx_sync_log
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_onyx_config_updated
BEFORE UPDATE ON public.onyx_config
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Seed a single config row (disabled by default)
INSERT INTO public.onyx_config (enabled) VALUES (false);
