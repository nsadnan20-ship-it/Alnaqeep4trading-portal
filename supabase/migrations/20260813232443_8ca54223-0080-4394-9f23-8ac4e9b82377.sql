CREATE OR REPLACE FUNCTION public.guard_customer_order_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- سياق خادمي/مهام مجدولة (بدون مستخدم) أو موظف مخوّل: لا قيود
  IF auth.uid() IS NULL
     OR public.can_manage_orders(auth.uid())
     OR public.is_admin_any(auth.uid()) THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'forbidden: not order owner' USING ERRCODE = '42501';
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.order_number IS DISTINCT FROM OLD.order_number
     OR NEW.order_code IS DISTINCT FROM OLD.order_code
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.total IS DISTINCT FROM OLD.total
     OR NEW.tier IS DISTINCT FROM OLD.tier
     OR NEW.notes IS DISTINCT FROM OLD.notes
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     OR NEW.cancel_reason IS DISTINCT FROM OLD.cancel_reason
     OR NEW.received_at IS DISTINCT FROM OLD.received_at
     OR NEW.admin_read_at IS DISTINCT FROM OLD.admin_read_at
     OR NEW.admin_read_by IS DISTINCT FROM OLD.admin_read_by
     OR NEW.items_modified IS DISTINCT FROM OLD.items_modified
     OR NEW.statement IS DISTINCT FROM OLD.statement
     OR NEW.stock_deducted IS DISTINCT FROM OLD.stock_deducted
     OR NEW.price_snapshot IS DISTINCT FROM OLD.price_snapshot
     OR NEW.invoice_snapshot IS DISTINCT FROM OLD.invoice_snapshot
     OR NEW.last_admin_edit_at IS DISTINCT FROM OLD.last_admin_edit_at
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
  THEN
    RAISE EXCEPTION 'forbidden: customers may only update rating and feedback' USING ERRCODE = '42501';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;