
ALTER TABLE public.ai_sync_batches ADD COLUMN IF NOT EXISTS source_kind text NOT NULL DEFAULT 'manual';

CREATE TABLE IF NOT EXISTS public.ai_stock_movements_snapshot (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.ai_sync_batches(id) ON DELETE CASCADE,
  sku text NOT NULL,
  movement_date date,
  movement_type text,
  qty_in numeric(14,3) DEFAULT 0,
  qty_out numeric(14,3) DEFAULT 0,
  balance numeric(14,3),
  warehouse text,
  reference text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_moves_batch_idx ON public.ai_stock_movements_snapshot(batch_id);
CREATE INDEX IF NOT EXISTS ai_moves_sku_date_idx ON public.ai_stock_movements_snapshot(sku, movement_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_stock_movements_snapshot TO authenticated;
GRANT ALL ON public.ai_stock_movements_snapshot TO service_role;
ALTER TABLE public.ai_stock_movements_snapshot ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_moves_admin_all" ON public.ai_stock_movements_snapshot
  TO authenticated USING (is_admin_any(auth.uid())) WITH CHECK (is_admin_any(auth.uid()));

CREATE TABLE IF NOT EXISTS public.ai_purchases_snapshot (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.ai_sync_batches(id) ON DELETE CASCADE,
  sku text NOT NULL,
  purchase_date date,
  quantity numeric(14,3) DEFAULT 0,
  cost numeric(14,2) DEFAULT 0,
  total numeric(14,2) DEFAULT 0,
  supplier_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_purch_batch_idx ON public.ai_purchases_snapshot(batch_id);
CREATE INDEX IF NOT EXISTS ai_purch_sku_date_idx ON public.ai_purchases_snapshot(sku, purchase_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_purchases_snapshot TO authenticated;
GRANT ALL ON public.ai_purchases_snapshot TO service_role;
ALTER TABLE public.ai_purchases_snapshot ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_purch_admin_all" ON public.ai_purchases_snapshot
  TO authenticated USING (is_admin_any(auth.uid())) WITH CHECK (is_admin_any(auth.uid()));
