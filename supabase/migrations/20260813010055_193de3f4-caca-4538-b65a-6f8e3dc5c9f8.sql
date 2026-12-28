DROP FUNCTION IF EXISTS public.test_org_isolation();

CREATE OR REPLACE FUNCTION public.org_probe_seed(_pid uuid)
RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_job uuid;
BEGIN
  ALTER TABLE public.products DISABLE TRIGGER trg_force_org_id;
  ALTER TABLE public.import_jobs DISABLE TRIGGER trg_force_org_id;
  ALTER TABLE public.outbox_events DISABLE TRIGGER trg_force_org_id;
  ALTER TABLE public.ai_usage_ledger DISABLE TRIGGER trg_force_org_id;
  ALTER TABLE public.error_logs DISABLE TRIGGER trg_force_org_id;

  INSERT INTO public.products(id, name, organization_id) VALUES (_pid, 'PROBE_OTHER_ORG', 'org_intruder');
  INSERT INTO public.import_jobs(organization_id, source, table_name) VALUES ('org_intruder','probe','products') RETURNING id INTO v_job;
  INSERT INTO public.outbox_events(organization_id, event_key, queue, topic, payload) VALUES ('org_intruder','probe-'||_pid::text,'analytics','probe','{}'::jsonb);
  INSERT INTO public.ai_usage_ledger(organization_id, request_id, feature, model_name, estimated_cost, routing_tier, status) VALUES ('org_intruder','probe-'||_pid::text,'assistant','m',1,'server_sandbox','ok');
  INSERT INTO public.error_logs(organization_id, level, source, message) VALUES ('org_intruder','error','probe','probe');

  ALTER TABLE public.products ENABLE TRIGGER trg_force_org_id;
  ALTER TABLE public.import_jobs ENABLE TRIGGER trg_force_org_id;
  ALTER TABLE public.outbox_events ENABLE TRIGGER trg_force_org_id;
  ALTER TABLE public.ai_usage_ledger ENABLE TRIGGER trg_force_org_id;
  ALTER TABLE public.error_logs ENABLE TRIGGER trg_force_org_id;
  RETURN v_job;
END; $$;

CREATE OR REPLACE FUNCTION public.org_probe_report(_pid uuid)
RETURNS TABLE (check_name text, passed boolean, detail text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT 'other_org_product_intact', count(*) = 1, format('rows=%s', count(*))
  FROM public.products WHERE id = _pid AND name = 'PROBE_OTHER_ORG'
  UNION ALL
  SELECT 'other_org_import_intact', count(*) = 1, format('rows=%s', count(*))
  FROM public.import_jobs WHERE organization_id = 'org_intruder'
  UNION ALL
  SELECT 'other_org_logs_intact', count(*) = 1, format('rows=%s', count(*))
  FROM public.error_logs WHERE organization_id = 'org_intruder';
$$;

CREATE OR REPLACE FUNCTION public.org_probe_cleanup(_pid uuid)
RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.products WHERE id = _pid;
  DELETE FROM public.import_jobs WHERE organization_id = 'org_intruder';
  DELETE FROM public.outbox_events WHERE organization_id = 'org_intruder';
  DELETE FROM public.ai_usage_ledger WHERE organization_id = 'org_intruder';
  DELETE FROM public.error_logs WHERE organization_id = 'org_intruder';
END; $$;

REVOKE ALL ON FUNCTION public.org_probe_seed(uuid), public.org_probe_report(uuid), public.org_probe_cleanup(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.org_probe_seed(uuid), public.org_probe_report(uuid), public.org_probe_cleanup(uuid) TO service_role, postgres;
DO $g$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sandbox_exec') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.org_probe_seed(uuid), public.org_probe_report(uuid), public.org_probe_cleanup(uuid) TO sandbox_exec';
    EXECUTE 'GRANT authenticated TO sandbox_exec';
  END IF;
END $g$;