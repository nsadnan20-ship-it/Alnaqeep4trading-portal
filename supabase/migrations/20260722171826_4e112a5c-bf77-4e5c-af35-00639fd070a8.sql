
-- 1. Rebuild handle_new_user with error logging (never fail signup)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  meta JSONB := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
  v_tier public.customer_tier;
BEGIN
  BEGIN
    v_tier := (meta->>'tier')::public.customer_tier;
  EXCEPTION WHEN OTHERS THEN
    v_tier := 'retail';
  END;

  BEGIN
    INSERT INTO public.profiles (id, full_name, shop_name, phone, tier, is_approved)
    VALUES (
      NEW.id,
      COALESCE(meta->>'full_name', 'مستخدم'),
      meta->>'shop_name',
      COALESCE(meta->>'phone', NEW.email),
      COALESCE(v_tier, 'retail'),
      false
    ) ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'customer')
    ON CONFLICT DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    -- Never block signup; log the error
    INSERT INTO public.audit_logs (action, entity, entity_id, meta)
    VALUES ('profile_creation_failed', 'auth.users', NEW.id,
            jsonb_build_object('error', SQLERRM, 'meta', meta));
  END;

  RETURN NEW;
END;
$$;

-- 2. Ensure trigger exists on auth.users (permanent fix)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. Self-healing function: backfill any missing profiles
CREATE OR REPLACE FUNCTION public.heal_missing_profiles()
RETURNS TABLE(healed_count INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n INT := 0;
BEGIN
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
END;
$$;

-- 4. System health check function
CREATE OR REPLACE FUNCTION public.system_health_check()
RETURNS TABLE(check_name TEXT, status TEXT, details TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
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
END;
$$;

GRANT EXECUTE ON FUNCTION public.heal_missing_profiles() TO service_role;
GRANT EXECUTE ON FUNCTION public.system_health_check() TO service_role, authenticated;

-- 5. Auto-heal on any missing profile access (safety net)
SELECT public.heal_missing_profiles();
