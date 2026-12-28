CREATE TABLE public.import_upload_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_size bigint NOT NULL,
  file_hash text NOT NULL,
  chunk_size integer NOT NULL,
  total_chunks integer NOT NULL,
  status text NOT NULL DEFAULT 'active',
  verified_hash text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.import_upload_sessions TO authenticated;
GRANT ALL ON public.import_upload_sessions TO service_role;
ALTER TABLE public.import_upload_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own upload sessions" ON public.import_upload_sessions
  FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.is_admin_any(auth.uid()))
  WITH CHECK (user_id = auth.uid());

CREATE TABLE public.import_upload_chunks (
  session_id uuid NOT NULL REFERENCES public.import_upload_sessions(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL,
  byte_size integer NOT NULL,
  sha256 text NOT NULL,
  data text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, chunk_index)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.import_upload_chunks TO authenticated;
GRANT ALL ON public.import_upload_chunks TO service_role;
ALTER TABLE public.import_upload_chunks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own upload chunks" ON public.import_upload_chunks
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.import_upload_sessions s WHERE s.id = session_id AND (s.user_id = auth.uid() OR public.is_admin_any(auth.uid()))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.import_upload_sessions s WHERE s.id = session_id AND s.user_id = auth.uid()));

CREATE INDEX idx_upload_sessions_hash ON public.import_upload_sessions (file_hash, status);

CREATE TRIGGER trg_import_upload_sessions_updated
  BEFORE UPDATE ON public.import_upload_sessions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();