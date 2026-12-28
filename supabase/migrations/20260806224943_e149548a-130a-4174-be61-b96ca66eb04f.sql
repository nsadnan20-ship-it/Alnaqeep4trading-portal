CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  meta JSONB := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
  v_tier public.customer_tier;
  v_owner text;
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

    SELECT lower(owner_email) INTO v_owner FROM public.system_owner WHERE id = 1;
    IF v_owner IS NOT NULL AND lower(COALESCE(NEW.email,'')) = v_owner THEN
      UPDATE public.profiles SET is_approved = true, is_active = true WHERE id = NEW.id;
      INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
      INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'system_admin') ON CONFLICT DO NOTHING;
      ALTER TABLE public.system_owner DISABLE TRIGGER trg_system_owner_immutable;
      UPDATE public.system_owner SET owner_user_id = NEW.id, updated_at = now() WHERE id = 1;
      ALTER TABLE public.system_owner ENABLE TRIGGER trg_system_owner_immutable;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO public.audit_logs (action, entity, entity_id, meta)
    VALUES ('profile_creation_failed', 'auth.users', NEW.id,
            jsonb_build_object('error', SQLERRM, 'meta', meta));
  END;

  RETURN NEW;
END;
$function$;