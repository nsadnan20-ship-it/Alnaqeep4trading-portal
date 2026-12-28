-- Phase 4: non-destructive duplicate index cleanup.
-- Keeps exactly one index per definition; unique constraints untouched.
DROP INDEX IF EXISTS public.ai_receivables_due_idx;
DROP INDEX IF EXISTS public.ai_products_sku_idx;
DROP INDEX IF EXISTS public.ai_stock_batch_idx;
DROP INDEX IF EXISTS public.ai_stock_sku_idx;
DROP INDEX IF EXISTS public.idx_ai_supplier_obl_due;
DROP INDEX IF EXISTS public.idx_audit_logs_created;
DROP INDEX IF EXISTS public.idx_audit_logs_created_at;
DROP INDEX IF EXISTS public.notifications_user_idx;