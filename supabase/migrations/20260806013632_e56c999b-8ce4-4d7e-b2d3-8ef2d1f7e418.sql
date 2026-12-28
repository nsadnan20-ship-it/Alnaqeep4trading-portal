CREATE TABLE public.financial_data_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('customer_receivables','supplier_obligations','cashiers_movement')),
  file_name text NOT NULL,
  file_type text NOT NULL DEFAULT 'excel',
  source text NOT NULL DEFAULT 'onyx_pro',
  batch_id uuid REFERENCES public.ai_sync_batches(id) ON DELETE SET NULL,
  rows_extracted integer NOT NULL DEFAULT 0,
  rows_failed integer NOT NULL DEFAULT 0,
  analysis_status text NOT NULL DEFAULT 'analyzed',
  archived_at timestamptz,
  notes text,
  uploaded_by uuid,
  imported_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.financial_data_files TO authenticated;
GRANT ALL ON public.financial_data_files TO service_role;

ALTER TABLE public.financial_data_files ENABLE ROW LEVEL SECURITY;

CREATE POLICY "fin_files_admin_all" ON public.financial_data_files
  FOR ALL TO authenticated
  USING (is_admin_any(auth.uid()))
  WITH CHECK (is_admin_any(auth.uid()));

CREATE INDEX idx_fin_files_kind_date ON public.financial_data_files (kind, imported_at DESC);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_financial_data_files_updated_at
BEFORE UPDATE ON public.financial_data_files
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();