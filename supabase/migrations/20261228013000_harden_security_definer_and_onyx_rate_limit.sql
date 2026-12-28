-- Defense-in-depth: prevent unauthenticated execution of SECURITY DEFINER RPCs.
-- Authenticated and service_role grants are intentionally preserved.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS signature
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND has_function_privilege('anon', p.oid, 'EXECUTE')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', r.signature);
  END LOOP;
END $$;

-- Internal Onyx rate-limit storage is backend-only; service_role bypasses RLS.
REVOKE ALL ON TABLE public.onyx_rate_limit FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.onyx_rate_limit TO service_role;
