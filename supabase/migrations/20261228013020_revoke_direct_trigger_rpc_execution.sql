-- Trigger functions must not be callable as user-facing RPCs.
-- PostgreSQL invokes trigger functions through their attached triggers; preserve
-- owner/service_role privileges while removing direct PUBLIC/anon/authenticated calls.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT DISTINCT p.oid::regprocedure AS signature
    FROM pg_trigger t
    JOIN pg_proc p ON p.oid = t.tgfoid
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND NOT t.tgisinternal
      AND p.prosecdef
  LOOP
    EXECUTE format(
      'REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated',
      r.signature
    );
  END LOOP;
END $$;
