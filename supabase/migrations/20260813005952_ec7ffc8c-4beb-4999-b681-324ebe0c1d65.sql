CREATE OR REPLACE FUNCTION public.test_org_isolation()
RETURNS TABLE (check_name text, passed boolean, detail text)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid;
  v_pid uuid := gen_random_uuid();
  v_job uuid;
  v_cnt int;
  v_msg text;
BEGIN
  SELECT id INTO v_uid FROM public.profiles ORDER BY created_at LIMIT 1;

  -- بذر سجلات تخص «org_intruder» بامتياز المالك (مسار غير متاح للعميل)
  ALTER TABLE public.products DISABLE TRIGGER trg_force_org_id;
  ALTER TABLE public.import_jobs DISABLE TRIGGER trg_force_org_id;
  ALTER TABLE public.outbox_events DISABLE TRIGGER trg_force_org_id;
  ALTER TABLE public.ai_usage_ledger DISABLE TRIGGER trg_force_org_id;
  ALTER TABLE public.error_logs DISABLE TRIGGER trg_force_org_id;

  INSERT INTO public.products(id, name, organization_id)
    VALUES (v_pid, 'PROBE_OTHER_ORG', 'org_intruder');
  INSERT INTO public.import_jobs(organization_id, source, table_name)
    VALUES ('org_intruder','probe','products') RETURNING id INTO v_job;
  INSERT INTO public.outbox_events(organization_id, event_key, queue, topic, payload)
    VALUES ('org_intruder','probe-'||v_pid::text,'default','probe','{}'::jsonb);
  INSERT INTO public.ai_usage_ledger(organization_id, request_id, feature, model_name,
                                     estimated_cost, routing_tier, status)
    VALUES ('org_intruder','probe-'||v_pid::text,'assistant','m',1,'server_sandbox','ok');
  INSERT INTO public.error_logs(organization_id, level, source, message)
    VALUES ('org_intruder','error','probe','probe');

  ALTER TABLE public.products ENABLE TRIGGER trg_force_org_id;
  ALTER TABLE public.import_jobs ENABLE TRIGGER trg_force_org_id;
  ALTER TABLE public.outbox_events ENABLE TRIGGER trg_force_org_id;
  ALTER TABLE public.ai_usage_ledger ENABLE TRIGGER trg_force_org_id;
  ALTER TABLE public.error_logs ENABLE TRIGGER trg_force_org_id;

  -- انتحال شخصية مستخدم حقيقي داخل مؤسسة default
  PERFORM set_config('request.jwt.claims',
    json_build_object('sub', COALESCE(v_uid::text, gen_random_uuid()::text), 'role','authenticated')::text, true);
  SET LOCAL ROLE authenticated;

  RETURN QUERY SELECT 'server_derived_org'::text, public.current_org_id() = 'default', public.current_org_id();

  SELECT count(*) INTO v_cnt FROM public.products WHERE organization_id = 'org_intruder';
  RETURN QUERY SELECT 'read_products_other_org'::text, v_cnt = 0, format('rows=%s', v_cnt);
  SELECT count(*) INTO v_cnt FROM public.import_jobs WHERE organization_id = 'org_intruder';
  RETURN QUERY SELECT 'read_import_other_org'::text, v_cnt = 0, format('rows=%s', v_cnt);
  SELECT count(*) INTO v_cnt FROM public.outbox_events WHERE organization_id = 'org_intruder';
  RETURN QUERY SELECT 'read_outbox_other_org'::text, v_cnt = 0, format('rows=%s', v_cnt);
  SELECT count(*) INTO v_cnt FROM public.ai_usage_ledger WHERE organization_id = 'org_intruder';
  RETURN QUERY SELECT 'read_ai_ledger_other_org'::text, v_cnt = 0, format('rows=%s', v_cnt);
  SELECT count(*) INTO v_cnt FROM public.error_logs WHERE organization_id = 'org_intruder';
  RETURN QUERY SELECT 'read_logs_other_org'::text, v_cnt = 0, format('rows=%s', v_cnt);

  BEGIN
    UPDATE public.products SET name = 'HACKED' WHERE id = v_pid;
    GET DIAGNOSTICS v_cnt = ROW_COUNT;
    RETURN QUERY SELECT 'update_other_org'::text, v_cnt = 0, format('updated=%s', v_cnt);
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
    RETURN QUERY SELECT 'update_other_org'::text, true, left(v_msg, 60);
  END;

  BEGIN
    DELETE FROM public.import_jobs WHERE id = v_job;
    GET DIAGNOSTICS v_cnt = ROW_COUNT;
    RETURN QUERY SELECT 'delete_other_org'::text, v_cnt = 0, format('deleted=%s', v_cnt);
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
    RETURN QUERY SELECT 'delete_other_org'::text, true, left(v_msg, 60);
  END;

  BEGIN
    INSERT INTO public.error_logs(organization_id, level, source, message)
      VALUES ('org_intruder','error','spoof','spoof');
    RETURN QUERY SELECT 'spoof_org_on_insert'::text, false, 'insert accepted (BAD)';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
    RETURN QUERY SELECT 'spoof_org_on_insert'::text, true, left(v_msg, 60);
  END;

  BEGIN
    UPDATE public.products SET organization_id = 'org_intruder'
      WHERE organization_id = public.current_org_id() AND deleted_at IS NULL;
    RETURN QUERY SELECT 'switch_org_on_update'::text, false, 'update accepted (BAD)';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
    RETURN QUERY SELECT 'switch_org_on_update'::text, true, left(v_msg, 60);
  END;

  BEGIN
    UPDATE public.profiles SET organization_id = 'org_intruder' WHERE id = v_uid;
    RETURN QUERY SELECT 'escalate_profile_org'::text, false, 'profile org changed (BAD)';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
    RETURN QUERY SELECT 'escalate_profile_org'::text, true, left(v_msg, 60);
  END;

  RESET ROLE;

  SELECT count(*) INTO v_cnt FROM public.products WHERE id = v_pid AND name = 'PROBE_OTHER_ORG';
  RETURN QUERY SELECT 'other_org_data_intact'::text, v_cnt = 1, format('rows=%s', v_cnt);

  -- تنظيف
  DELETE FROM public.products WHERE id = v_pid;
  DELETE FROM public.import_jobs WHERE organization_id = 'org_intruder';
  DELETE FROM public.outbox_events WHERE organization_id = 'org_intruder';
  DELETE FROM public.ai_usage_ledger WHERE organization_id = 'org_intruder';
  DELETE FROM public.error_logs WHERE organization_id = 'org_intruder';
END;
$$;

REVOKE ALL ON FUNCTION public.test_org_isolation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.test_org_isolation() TO service_role, postgres;
DO $g$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sandbox_exec') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.test_org_isolation() TO sandbox_exec';
  END IF;
END $g$;