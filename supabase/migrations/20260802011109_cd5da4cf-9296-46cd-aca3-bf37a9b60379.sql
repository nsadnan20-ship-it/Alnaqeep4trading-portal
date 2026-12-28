-- ============================================================
-- Phase 1 / Migration 04 : owner bootstrap lock + Onyx guards
-- ============================================================

-- 1) Owner bootstrap: single-row, one-shot, DB-enforced
CREATE TABLE IF NOT EXISTS public.owner_bootstrap_state (
  id integer PRIMARY KEY DEFAULT 1,
  completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  completed_user_id uuid,
  attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT owner_bootstrap_single_row CHECK (id = 1)
);
GRANT SELECT ON public.owner_bootstrap_state TO authenticated;
GRANT ALL ON public.owner_bootstrap_state TO service_role;
ALTER TABLE public.owner_bootstrap_state ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS obs_read_admin ON public.owner_bootstrap_state;
CREATE POLICY obs_read_admin ON public.owner_bootstrap_state
  FOR SELECT TO authenticated USING (public.is_admin_any(auth.uid()));

-- Seed the row and mark it already completed when an admin already exists,
-- so an existing production system can never re-run the bootstrap.
INSERT INTO public.owner_bootstrap_state (id, completed, completed_at)
VALUES (
  1,
  EXISTS (SELECT 1 FROM public.user_roles WHERE role IN ('admin','system_admin')),
  CASE WHEN EXISTS (SELECT 1 FROM public.user_roles WHERE role IN ('admin','system_admin'))
       THEN now() ELSE NULL END
)
ON CONFLICT (id) DO NOTHING;

-- Status probe (safe to call unauthenticated via server function only)
CREATE OR REPLACE FUNCTION public.owner_bootstrap_status()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE((SELECT completed FROM public.owner_bootstrap_state WHERE id = 1), false)
      OR EXISTS (SELECT 1 FROM public.user_roles WHERE role IN ('admin','system_admin'))
$$;
REVOKE ALL ON FUNCTION public.owner_bootstrap_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_bootstrap_status() TO authenticated, service_role;

-- Atomic one-shot claim. Row lock makes two concurrent requests serialize;
-- only the first one can flip completed=false -> true.
CREATE OR REPLACE FUNCTION public.claim_owner_bootstrap()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE _done boolean;
BEGIN
  INSERT INTO public.owner_bootstrap_state (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

  SELECT completed INTO _done
  FROM public.owner_bootstrap_state WHERE id = 1
  FOR UPDATE;                          -- serializes concurrent callers

  UPDATE public.owner_bootstrap_state
     SET attempts = attempts + 1, updated_at = now()
   WHERE id = 1;

  IF _done THEN
    INSERT INTO public.audit_logs (action, entity, entity_id, meta)
    VALUES ('owner_bootstrap_rejected', 'owner_bootstrap', '1',
            jsonb_build_object('reason', 'already_completed'));
    RETURN 'already_completed';
  END IF;

  IF EXISTS (SELECT 1 FROM public.user_roles WHERE role IN ('admin','system_admin')) THEN
    UPDATE public.owner_bootstrap_state
       SET completed = true, completed_at = now(), updated_at = now()
     WHERE id = 1;
    INSERT INTO public.audit_logs (action, entity, entity_id, meta)
    VALUES ('owner_bootstrap_rejected', 'owner_bootstrap', '1',
            jsonb_build_object('reason', 'admin_exists'));
    RETURN 'admin_exists';
  END IF;

  UPDATE public.owner_bootstrap_state
     SET completed = true, completed_at = now(), updated_at = now()
   WHERE id = 1;

  INSERT INTO public.audit_logs (action, entity, entity_id, meta)
  VALUES ('owner_bootstrap_claimed', 'owner_bootstrap', '1', '{}'::jsonb);

  RETURN 'granted';
END; $$;
REVOKE ALL ON FUNCTION public.claim_owner_bootstrap() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_owner_bootstrap() TO service_role;

CREATE OR REPLACE FUNCTION public.finish_owner_bootstrap(_user_id uuid, _ok boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF _ok THEN
    UPDATE public.owner_bootstrap_state
       SET completed = true, completed_at = now(),
           completed_user_id = _user_id, updated_at = now()
     WHERE id = 1;
    INSERT INTO public.audit_logs (action, entity, entity_id, meta)
    VALUES ('owner_bootstrap_success', 'owner_bootstrap', '1',
            jsonb_build_object('user_id', _user_id));
  ELSE
    -- release the claim so a genuine first-run failure is recoverable
    UPDATE public.owner_bootstrap_state
       SET completed = false, updated_at = now()
     WHERE id = 1 AND completed_user_id IS NULL;
    INSERT INTO public.audit_logs (action, entity, entity_id, meta)
    VALUES ('owner_bootstrap_failed', 'owner_bootstrap', '1', '{}'::jsonb);
  END IF;
END; $$;
REVOKE ALL ON FUNCTION public.finish_owner_bootstrap(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_owner_bootstrap(uuid, boolean) TO service_role;

-- 2) Onyx rate limiting (server-side, per key fingerprint / source)
CREATE TABLE IF NOT EXISTS public.onyx_rate_limit (
  id bigserial PRIMARY KEY,
  subject text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.onyx_rate_limit TO service_role;
ALTER TABLE public.onyx_rate_limit ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_onyx_rl_subject_time
  ON public.onyx_rate_limit (subject, occurred_at DESC);

CREATE OR REPLACE FUNCTION public.onyx_rate_check(_subject text, _limit int DEFAULT 10)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE _n int;
BEGIN
  DELETE FROM public.onyx_rate_limit WHERE occurred_at < now() - interval '10 minutes';
  SELECT count(*) INTO _n
  FROM public.onyx_rate_limit
  WHERE subject = _subject AND occurred_at > now() - interval '1 minute';
  IF _n >= _limit THEN
    RETURN false;
  END IF;
  INSERT INTO public.onyx_rate_limit (subject) VALUES (_subject);
  RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.onyx_rate_check(text, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.onyx_rate_check(text, int) TO service_role;

-- 3) Onyx idempotency: identical payload replay must not duplicate data
CREATE TABLE IF NOT EXISTS public.onyx_idempotency (
  payload_key text PRIMARY KEY,
  dataset text NOT NULL,
  batch_id uuid,
  rows_written integer NOT NULL DEFAULT 0,
  request_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.onyx_idempotency TO service_role;
ALTER TABLE public.onyx_idempotency ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS onyx_idem_read_admin ON public.onyx_idempotency;
CREATE POLICY onyx_idem_read_admin ON public.onyx_idempotency
  FOR SELECT TO authenticated USING (public.is_admin_any(auth.uid()));
GRANT SELECT ON public.onyx_idempotency TO authenticated;

-- request_id column on the sync log (summary only, no payload)
ALTER TABLE public.onyx_sync_log ADD COLUMN IF NOT EXISTS request_id text;

-- ============================================================
-- ROLLBACK (manual):
--   DROP FUNCTION public.claim_owner_bootstrap();
--   DROP FUNCTION public.finish_owner_bootstrap(uuid, boolean);
--   DROP FUNCTION public.owner_bootstrap_status();
--   DROP FUNCTION public.onyx_rate_check(text, int);
--   DROP TABLE public.owner_bootstrap_state, public.onyx_rate_limit, public.onyx_idempotency;
--   ALTER TABLE public.onyx_sync_log DROP COLUMN request_id;
-- ============================================================