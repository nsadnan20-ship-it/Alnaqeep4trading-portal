CREATE OR REPLACE FUNCTION public.guard_profile_self_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- سياق خادمي/مهام مجدولة أو إدارة مخوّلة: لا قيود
  IF auth.uid() IS NULL
     OR public.is_admin_any(auth.uid())
     OR public.can_manage_customers(auth.uid()) THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'forbidden: not profile owner' USING ERRCODE = '42501';
  END IF;

  -- المسموح للعميل: full_name, shop_name, city فقط
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.tier IS DISTINCT FROM OLD.tier
     OR NEW.is_approved IS DISTINCT FROM OLD.is_approved
     OR NEW.is_active IS DISTINCT FROM OLD.is_active
     OR NEW.suspended IS DISTINCT FROM OLD.suspended
     OR NEW.archived_at IS DISTINCT FROM OLD.archived_at
     OR NEW.customer_code IS DISTINCT FROM OLD.customer_code
     OR NEW.account_no IS DISTINCT FROM OLD.account_no
     OR NEW.customer_group IS DISTINCT FROM OLD.customer_group
     OR NEW.last_deal_date IS DISTINCT FROM OLD.last_deal_date
     OR NEW.phone IS DISTINCT FROM OLD.phone
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
  THEN
    RAISE EXCEPTION 'forbidden: customers may only update full_name, shop_name and city'
      USING ERRCODE = '42501';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_self_update ON public.profiles;
CREATE TRIGGER trg_guard_profile_self_update
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_profile_self_update();

DROP POLICY IF EXISTS "profiles update self" ON public.profiles;
CREATE POLICY "profiles update self" ON public.profiles
FOR UPDATE TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);