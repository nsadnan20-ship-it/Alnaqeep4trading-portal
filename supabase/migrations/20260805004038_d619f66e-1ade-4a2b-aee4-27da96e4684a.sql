CREATE TABLE IF NOT EXISTS public.import_field_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_table text NOT NULL,
  header_key text NOT NULL,
  header_sample text,
  field text NOT NULL,
  hits integer NOT NULL DEFAULT 1,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (target_table, header_key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.import_field_mappings TO authenticated;
GRANT ALL ON public.import_field_mappings TO service_role;

ALTER TABLE public.import_field_mappings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "staff_read_import_mappings" ON public.import_field_mappings
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));

CREATE POLICY "staff_write_import_mappings" ON public.import_field_mappings
  FOR ALL TO authenticated
  USING (public.is_staff(auth.uid()))
  WITH CHECK (public.is_staff(auth.uid()));

CREATE TRIGGER trg_import_field_mappings_updated_at
  BEFORE UPDATE ON public.import_field_mappings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();