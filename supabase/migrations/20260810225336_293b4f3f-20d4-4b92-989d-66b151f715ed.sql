ALTER TABLE public.admin_settings
  ADD COLUMN IF NOT EXISTS backup_frequency_hours integer NOT NULL DEFAULT 24,
  ADD COLUMN IF NOT EXISTS backup_max_points integer NOT NULL DEFAULT 10;

-- FIFO: keep only the newest N restore points (N from admin_settings).
CREATE OR REPLACE FUNCTION public.purge_restore_points()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _max integer;
  _deleted integer := 0;
BEGIN
  SELECT COALESCE(MAX(backup_max_points), 10) INTO _max FROM public.admin_settings;
  IF _max IS NULL OR _max < 1 THEN _max := 10; END IF;

  WITH ranked AS (
    SELECT id, row_number() OVER (ORDER BY created_at DESC) AS rn
    FROM public.system_restore_points
  )
  DELETE FROM public.system_restore_points p
  USING ranked r
  WHERE p.id = r.id AND r.rn > _max;

  GET DIAGNOSTICS _deleted = ROW_COUNT;
  RETURN _deleted;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_purge_restore_points()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  PERFORM public.purge_restore_points();
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_restore_points_fifo ON public.system_restore_points;
CREATE TRIGGER trg_restore_points_fifo
AFTER INSERT ON public.system_restore_points
FOR EACH STATEMENT EXECUTE FUNCTION public.trg_purge_restore_points();

-- Creates an automatic restore point when the configured interval has elapsed.
CREATE OR REPLACE FUNCTION public.auto_backup_tick()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _hours integer;
  _last timestamptz;
  _id uuid;
BEGIN
  IF NOT public.is_admin_any(auth.uid()) THEN
    RAISE EXCEPTION 'غير مخوّل';
  END IF;

  SELECT COALESCE(MAX(backup_frequency_hours), 24) INTO _hours FROM public.admin_settings;
  IF _hours IS NULL OR _hours < 1 THEN
    RETURN jsonb_build_object('created', false, 'reason', 'disabled');
  END IF;

  SELECT MAX(created_at) INTO _last
  FROM public.system_restore_points WHERE kind = 'auto';

  IF _last IS NOT NULL AND _last > now() - make_interval(hours => _hours) THEN
    RETURN jsonb_build_object('created', false, 'next_due', _last + make_interval(hours => _hours));
  END IF;

  _id := public.create_restore_point('نسخة احتياطية آلية', 'أُنشئت تلقائيًا حسب جدول النسخ الاحتياطي', 'auto');
  RETURN jsonb_build_object('created', true, 'id', _id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.auto_backup_tick() TO authenticated;
GRANT EXECUTE ON FUNCTION public.purge_restore_points() TO authenticated;