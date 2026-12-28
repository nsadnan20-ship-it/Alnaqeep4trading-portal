-- ============================================================
-- Phase 1 / Migration 02 : audit_logs + error_logs hardening
-- ============================================================

INSERT INTO public.security_hardening_backups (phase, kind, object_name, definition)
SELECT 'phase-01', 'policy', schemaname||'.'||tablename||'.'||policyname,
       'CMD='||cmd||' ROLES='||roles::text||' USING='||COALESCE(qual,'-')||' CHECK='||COALESCE(with_check,'-')
FROM pg_policies
WHERE schemaname='public' AND tablename IN ('audit_logs','error_logs');

-- 1) Rejected/abuse counter (summary only, never payload)
CREATE TABLE IF NOT EXISTS public.security_rate_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel text NOT NULL,
  subject text,
  reason text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.security_rate_events TO authenticated;
GRANT ALL ON public.security_rate_events TO service_role;
ALTER TABLE public.security_rate_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sre_read_staff ON public.security_rate_events;
CREATE POLICY sre_read_staff ON public.security_rate_events
  FOR SELECT TO authenticated USING (public.is_admin_any(auth.uid()));
CREATE INDEX IF NOT EXISTS idx_sre_occurred ON public.security_rate_events (occurred_at DESC);

-- 2) audit_logs : no direct client insert at all
DROP POLICY IF EXISTS "audit insert own" ON public.audit_logs;
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM authenticated, anon;
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;

-- 3) Governed audit channel: actor/time/role are derived server-side
CREATE OR REPLACE FUNCTION public.log_audit_event(
  _action text,
  _entity text,
  _entity_id text DEFAULT NULL,
  _meta jsonb DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _uid uuid := auth.uid();
  _name text;
  _id uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
  IF _action IS NULL OR length(trim(_action)) = 0 THEN RAISE EXCEPTION 'invalid_action'; END IF;

  SELECT full_name INTO _name FROM public.profiles WHERE id = _uid;

  INSERT INTO public.audit_logs (actor_id, actor_name, action, entity, entity_id, meta, created_at)
  VALUES (
    _uid,                                   -- never client supplied
    _name,
    left(_action, 120),
    left(COALESCE(_entity,'unknown'), 120),
    left(COALESCE(_entity_id,''), 200),
    CASE WHEN _meta IS NULL THEN NULL
         WHEN length(_meta::text) > 8000 THEN jsonb_build_object('truncated', true)
         ELSE _meta END,
    now()                                   -- never client supplied
  )
  RETURNING id INTO _id;
  RETURN _id;
END; $$;
REVOKE ALL ON FUNCTION public.log_audit_event(text,text,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_audit_event(text,text,text,jsonb) TO authenticated, service_role;

-- 4) error_logs : no direct client insert
DROP POLICY IF EXISTS authenticated_can_report_errors ON public.error_logs;
REVOKE INSERT ON public.error_logs FROM authenticated, anon;
GRANT SELECT ON public.error_logs TO authenticated;
GRANT UPDATE, DELETE ON public.error_logs TO authenticated; -- still gated by RLS policies
GRANT ALL ON public.error_logs TO service_role;

-- 5) Governed client error channel with per-user rate limit + secret scrubbing
CREATE OR REPLACE FUNCTION public.log_client_error(
  _message text,
  _level text DEFAULT 'error',
  _source text DEFAULT 'client',
  _stack text DEFAULT NULL,
  _url text DEFAULT NULL,
  _user_agent text DEFAULT NULL,
  _meta jsonb DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _uid uuid := auth.uid();
  _recent int;
  _lvl text;
  _clean_meta jsonb;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
  IF _message IS NULL OR length(trim(_message)) = 0 THEN RETURN false; END IF;

  SELECT count(*) INTO _recent
  FROM public.error_logs
  WHERE user_id = _uid AND created_at > now() - interval '1 minute';

  IF _recent >= 20 THEN
    INSERT INTO public.security_rate_events (channel, subject, reason)
    VALUES ('error_logs', _uid::text, 'rate_limited');
    RETURN false;
  END IF;

  _lvl := CASE WHEN _level IN ('error','warning','info') THEN _level ELSE 'error' END;

  _clean_meta := CASE
    WHEN _meta IS NULL THEN NULL
    ELSE (
      SELECT COALESCE(jsonb_object_agg(k, v), '{}'::jsonb)
      FROM jsonb_each(_meta) AS e(k, v)
      WHERE lower(k) NOT SIMILAR TO
        '%(token|secret|password|passwd|apikey|api_key|authorization|cookie|session|bearer|credential|service_role|jwt)%'
    )
  END;
  IF _clean_meta IS NOT NULL AND length(_clean_meta::text) > 4000 THEN
    _clean_meta := jsonb_build_object('truncated', true);
  END IF;

  INSERT INTO public.error_logs
    (user_id, level, source, message, stack, url, user_agent, meta, resolved, created_at)
  VALUES (
    _uid,                                  -- never client supplied
    _lvl,
    left(COALESCE(_source,'client'), 100),
    left(regexp_replace(_message, '(?i)(bearer\s+[a-z0-9._\-]+|eyJ[a-zA-Z0-9._\-]{20,}|sb_(secret|publishable)_[a-zA-Z0-9._\-]+)', '[redacted]', 'g'), 2000),
    left(regexp_replace(COALESCE(_stack,''), '(?i)(bearer\s+[a-z0-9._\-]+|eyJ[a-zA-Z0-9._\-]{20,})', '[redacted]', 'g'), 8000),
    left(COALESCE(_url,''), 500),
    left(COALESCE(_user_agent,''), 400),
    _clean_meta,
    false,
    now()                                  -- never client supplied
  );
  RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.log_client_error(text,text,text,text,text,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_client_error(text,text,text,text,text,text,jsonb) TO authenticated, service_role;

-- ============================================================
-- ROLLBACK (manual):
--   CREATE POLICY "audit insert own" ON public.audit_logs FOR INSERT TO authenticated WITH CHECK (auth.uid() = actor_id);
--   GRANT INSERT ON public.audit_logs TO authenticated;
--   CREATE POLICY authenticated_can_report_errors ON public.error_logs FOR INSERT TO authenticated WITH CHECK (true);
--   GRANT INSERT ON public.error_logs TO authenticated;
--   DROP FUNCTION public.log_audit_event(text,text,text,jsonb);
--   DROP FUNCTION public.log_client_error(text,text,text,text,text,text,jsonb);
--   DROP TABLE public.security_rate_events;
-- ============================================================