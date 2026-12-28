-- 1) Sole owner singleton
CREATE TABLE IF NOT EXISTS public.system_owner (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  owner_email text NOT NULL,
  owner_user_id uuid,
  locked boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.system_owner TO authenticated;
GRANT ALL ON public.system_owner TO service_role;
ALTER TABLE public.system_owner ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "system_owner_read_staff" ON public.system_owner;
CREATE POLICY "system_owner_read_staff" ON public.system_owner
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));

INSERT INTO public.system_owner (id, owner_email)
VALUES (1, 'archive-6858d3625b69@example.invalid')
ON CONFLICT (id) DO NOTHING;

UPDATE public.system_owner
   SET owner_user_id = (SELECT id FROM auth.users WHERE lower(email) = 'archive-6858d3625b69@example.invalid' LIMIT 1),
       updated_at = now()
 WHERE id = 1;

-- 2) Immutable ownership record
CREATE OR REPLACE FUNCTION public.block_owner_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RAISE EXCEPTION 'ملكية النظام ثابتة ومعتمدة، ولا يُسمح بتغيير المالك أو إضافة مالك آخر.';
END; $$;

DROP TRIGGER IF EXISTS trg_system_owner_immutable ON public.system_owner;
CREATE TRIGGER trg_system_owner_immutable
  BEFORE INSERT OR UPDATE OR DELETE ON public.system_owner
  FOR EACH ROW EXECUTE FUNCTION public.block_owner_mutation();

-- 3) admin_settings owner fields frozen
CREATE OR REPLACE FUNCTION public.freeze_subscription_owner()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.subscription_owner_name IS DISTINCT FROM OLD.subscription_owner_name
     OR NEW.subscription_owner_email IS DISTINCT FROM OLD.subscription_owner_email
     OR NEW.workspace_name IS DISTINCT FROM OLD.workspace_name THEN
    RAISE EXCEPTION 'ملكية النظام ثابتة ومعتمدة، ولا يُسمح بتغيير المالك أو إضافة مالك آخر.';
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_admin_settings_owner_frozen ON public.admin_settings;
CREATE TRIGGER trg_admin_settings_owner_frozen
  BEFORE UPDATE ON public.admin_settings
  FOR EACH ROW EXECUTE FUNCTION public.freeze_subscription_owner();

-- 4) ownership_changes becomes read-only history
DO $$
DECLARE p record;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='ownership_changes' LOOP
    EXECUTE format('DROP POLICY %I ON public.ownership_changes', p.policyname);
  END LOOP;
END $$;

REVOKE INSERT, UPDATE, DELETE ON public.ownership_changes FROM anon, authenticated;
GRANT SELECT ON public.ownership_changes TO authenticated;
GRANT ALL ON public.ownership_changes TO service_role;

CREATE POLICY "ownership_history_read_admin" ON public.ownership_changes
  FOR SELECT TO authenticated USING (public.is_admin_any(auth.uid()));

DROP TRIGGER IF EXISTS trg_ownership_changes_readonly ON public.ownership_changes;
CREATE TRIGGER trg_ownership_changes_readonly
  BEFORE INSERT OR UPDATE OR DELETE ON public.ownership_changes
  FOR EACH ROW EXECUTE FUNCTION public.block_owner_mutation();

-- 5) Only the sole owner email may hold the top-level system_admin role
CREATE OR REPLACE FUNCTION public.enforce_sole_owner_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE _email text; _owner text;
BEGIN
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF NEW.role <> 'system_admin' THEN RETURN NEW; END IF;
  SELECT lower(owner_email) INTO _owner FROM public.system_owner WHERE id = 1;
  SELECT lower(email) INTO _email FROM auth.users WHERE id = NEW.user_id;
  IF _email IS DISTINCT FROM _owner THEN
    RAISE EXCEPTION 'ملكية النظام ثابتة ومعتمدة، ولا يُسمح بتغيير المالك أو إضافة مالك آخر.';
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_enforce_sole_owner_role ON public.user_roles;
CREATE TRIGGER trg_enforce_sole_owner_role
  BEFORE INSERT OR UPDATE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_sole_owner_role();

-- 6) Strip top-level owner role from anyone other than the sole owner
DELETE FROM public.user_roles ur
 WHERE ur.role = 'system_admin'
   AND ur.user_id IS DISTINCT FROM (SELECT owner_user_id FROM public.system_owner WHERE id = 1);

-- 7) Grant the sole owner the top role when the account exists
INSERT INTO public.user_roles (user_id, role)
SELECT owner_user_id, 'system_admin' FROM public.system_owner
 WHERE id = 1 AND owner_user_id IS NOT NULL
ON CONFLICT DO NOTHING;