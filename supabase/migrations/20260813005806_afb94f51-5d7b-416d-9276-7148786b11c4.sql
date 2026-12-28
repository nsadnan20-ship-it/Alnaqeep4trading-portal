GRANT EXECUTE ON FUNCTION public.test_org_isolation() TO service_role, postgres;
ALTER FUNCTION public.test_org_isolation() SET search_path = public;