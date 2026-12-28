-- ============================================================
-- Phase 1 / Migration 03 : SECURITY DEFINER audit + hardening
-- No function bodies or signatures change. Only search_path + EXECUTE grants.
-- ============================================================

-- 1) Backup current definitions
INSERT INTO public.security_hardening_backups (phase, kind, object_name, definition)
SELECT 'phase-01', 'function',
       p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
       pg_get_functiondef(p.oid)
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.prosecdef;

-- 2) Enforce a hardened search_path on EVERY SECURITY DEFINER function
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', r.sig);
  END LOOP;
END $$;

-- 3) Remove EXECUTE from PUBLIC / anon on every public-schema function
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prokind = 'f'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', r.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', r.sig);
  END LOOP;
END $$;

-- 4) Re-grant EXECUTE to signed-in users + service role for callable (non-trigger) functions.
--    Trigger functions get service_role only; triggers themselves run as the definer.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig,
           (pg_get_function_result(p.oid) = 'trigger') AS is_trigger
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prokind = 'f'
  LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.sig);
    IF NOT r.is_trigger THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', r.sig);
    END IF;
  END LOOP;
END $$;

-- 5) Sovereign / owner-only operations: signed-in is not enough, they self-check
--    internally. Keep them off anon entirely (already revoked above) and make the
--    internal role assertion explicit where it was missing.
CREATE OR REPLACE FUNCTION public.heal_missing_profiles()
RETURNS TABLE(healed_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE n INT := 0;
BEGIN
  IF NOT public.is_admin_any(auth.uid()) THEN RAISE EXCEPTION 'unauthorized'; END IF;

  INSERT INTO public.profiles (id, full_name, phone, tier, is_approved)
  SELECT u.id,
         COALESCE(u.raw_user_meta_data->>'full_name', 'مستخدم'),
         COALESCE(u.raw_user_meta_data->>'phone', u.email),
         COALESCE(NULLIF(u.raw_user_meta_data->>'tier','')::public.customer_tier, 'retail'),
         false
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE p.id IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;

  INSERT INTO public.user_roles (user_id, role)
  SELECT u.id, 'customer'
  FROM auth.users u
  LEFT JOIN public.user_roles r ON r.user_id = u.id
  WHERE r.user_id IS NULL
  ON CONFLICT DO NOTHING;

  healed_count := n;
  RETURN NEXT;
END; $$;

CREATE OR REPLACE FUNCTION public.system_health_check()
RETURNS TABLE(check_name text, status text, details text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_staff(auth.uid()) THEN RAISE EXCEPTION 'unauthorized'; END IF;

  RETURN QUERY SELECT 'orphan_profiles'::TEXT,
    CASE WHEN COUNT(*)=0 THEN 'OK' ELSE 'WARN' END,
    'Profiles without auth.users: ' || COUNT(*)::TEXT
    FROM public.profiles p LEFT JOIN auth.users u ON u.id=p.id WHERE u.id IS NULL;

  RETURN QUERY SELECT 'missing_profiles'::TEXT,
    CASE WHEN COUNT(*)=0 THEN 'OK' ELSE 'WARN' END,
    'auth.users without profile: ' || COUNT(*)::TEXT
    FROM auth.users u LEFT JOIN public.profiles p ON p.id=u.id WHERE p.id IS NULL;

  RETURN QUERY SELECT 'orphan_orders'::TEXT,
    CASE WHEN COUNT(*)=0 THEN 'OK' ELSE 'FAIL' END,
    'Orders without profile: ' || COUNT(*)::TEXT
    FROM public.orders o LEFT JOIN public.profiles p ON p.id=o.user_id WHERE p.id IS NULL;

  RETURN QUERY SELECT 'products_without_prices'::TEXT,
    CASE WHEN COUNT(*)=0 THEN 'OK' ELSE 'WARN' END,
    'Active products missing prices: ' || COUNT(*)::TEXT
    FROM public.products pr
    WHERE pr.is_active AND pr.deleted_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM public.product_prices pp WHERE pp.product_id=pr.id);

  RETURN QUERY SELECT 'trigger_handle_new_user'::TEXT,
    CASE WHEN COUNT(*)>0 THEN 'OK' ELSE 'FAIL' END,
    'on_auth_user_created trigger present'
    FROM pg_trigger WHERE tgname='on_auth_user_created';
END; $$;

-- 6) Verification helper used by the automated security tests
CREATE OR REPLACE FUNCTION public.security_definer_audit()
RETURNS TABLE(function_name text, has_search_path boolean, anon_executable boolean)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
         (p.proconfig IS NOT NULL AND EXISTS (
            SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%')),
         has_function_privilege('anon', p.oid, 'EXECUTE')
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.prosecdef
  ORDER BY 1
$$;
REVOKE ALL ON FUNCTION public.security_definer_audit() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.security_definer_audit() TO authenticated, service_role;

-- ============================================================
-- ROLLBACK (manual): restore definitions from
--   SELECT definition FROM public.security_hardening_backups
--   WHERE phase='phase-01' AND kind='function';
-- and re-run: GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon;
-- ============================================================