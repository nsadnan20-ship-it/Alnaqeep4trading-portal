
-- Add archived_at column
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS archived_at timestamptz;

-- ===== Permission helpers =====
CREATE OR REPLACE FUNCTION public.can_manage_customers(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles
    WHERE user_id = _uid AND role IN ('admin','system_admin','customer_manager'))
$$;

-- Update is_staff to include customer_manager
CREATE OR REPLACE FUNCTION public.is_staff(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id
      AND role IN ('admin','system_admin','manager','warehouse','accountant','customer_manager')) $$;

-- ===== Block DELETE on profiles (soft-archive only) =====
DROP POLICY IF EXISTS "profiles delete admin" ON public.profiles;
CREATE POLICY "profiles delete blocked" ON public.profiles
  FOR DELETE TO authenticated USING (false);

-- Extra guard trigger (defense-in-depth for service_role / admin)
CREATE OR REPLACE FUNCTION public.block_profile_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'profile_hard_delete_disabled: use archive_user() instead';
END; $$;
DROP TRIGGER IF EXISTS trg_block_profile_delete ON public.profiles;
CREATE TRIGGER trg_block_profile_delete
BEFORE DELETE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.block_profile_delete();

-- ===== archive_user RPC =====
CREATE OR REPLACE FUNCTION public.archive_user(_user_id uuid, _reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _actor uuid := auth.uid();
BEGIN
  IF NOT (public.is_admin_any(_actor) OR public.can_manage_customers(_actor)) THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;
  UPDATE public.profiles
     SET is_active = false, archived_at = now()
   WHERE id = _user_id AND archived_at IS NULL;
  -- revoke all roles except leaving customer for historical linkage
  DELETE FROM public.user_roles WHERE user_id = _user_id AND role <> 'customer';
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, meta)
  VALUES (_actor, 'archive_user', 'profile', _user_id::text,
          jsonb_build_object('reason', _reason));
END; $$;
REVOKE ALL ON FUNCTION public.archive_user(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.archive_user(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.restore_user(_user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _actor uuid := auth.uid();
BEGIN
  IF NOT public.is_admin_any(_actor) THEN RAISE EXCEPTION 'unauthorized'; END IF;
  UPDATE public.profiles SET is_active = true, archived_at = NULL WHERE id = _user_id;
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id)
  VALUES (_actor, 'restore_user', 'profile', _user_id::text);
END; $$;
REVOKE ALL ON FUNCTION public.restore_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_user(uuid) TO authenticated;

-- ===== Sensitive profile-change trigger =====
CREATE OR REPLACE FUNCTION public.audit_profile_sensitive()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE changed jsonb := '{}'::jsonb;
BEGIN
  IF OLD.is_approved IS DISTINCT FROM NEW.is_approved THEN
    changed := changed || jsonb_build_object('is_approved',
      jsonb_build_object('from', OLD.is_approved, 'to', NEW.is_approved));
  END IF;
  IF OLD.is_active IS DISTINCT FROM NEW.is_active THEN
    changed := changed || jsonb_build_object('is_active',
      jsonb_build_object('from', OLD.is_active, 'to', NEW.is_active));
  END IF;
  IF OLD.tier IS DISTINCT FROM NEW.tier THEN
    changed := changed || jsonb_build_object('tier',
      jsonb_build_object('from', OLD.tier, 'to', NEW.tier));
  END IF;
  IF OLD.archived_at IS DISTINCT FROM NEW.archived_at THEN
    changed := changed || jsonb_build_object('archived_at',
      jsonb_build_object('from', OLD.archived_at, 'to', NEW.archived_at));
  END IF;
  IF changed <> '{}'::jsonb THEN
    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, old_value, new_value, meta)
    VALUES (auth.uid(), 'profile_sensitive_change', 'profile', NEW.id::text,
            to_jsonb(OLD), to_jsonb(NEW), changed);
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_audit_profile_sensitive ON public.profiles;
CREATE TRIGGER trg_audit_profile_sensitive
AFTER UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.audit_profile_sensitive();

-- ===== Refine profiles UPDATE policy: customer_manager can approve/tier/active =====
DROP POLICY IF EXISTS "profiles update own or admin" ON public.profiles;
CREATE POLICY "profiles update self" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles update by manager" ON public.profiles
  FOR UPDATE TO authenticated
  USING (public.is_admin_any(auth.uid()) OR public.can_manage_customers(auth.uid()))
  WITH CHECK (public.is_admin_any(auth.uid()) OR public.can_manage_customers(auth.uid()));
