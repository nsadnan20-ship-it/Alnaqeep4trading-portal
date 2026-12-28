CREATE TABLE public.system_restore_points (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  note text,
  kind text NOT NULL DEFAULT 'manual',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  rows_count integer NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  restored_at timestamptz,
  restored_by uuid
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.system_restore_points TO authenticated;
GRANT ALL ON public.system_restore_points TO service_role;

ALTER TABLE public.system_restore_points ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins manage restore points"
ON public.system_restore_points FOR ALL TO authenticated
USING (public.is_admin_any(auth.uid()))
WITH CHECK (public.is_admin_any(auth.uid()));

CREATE INDEX idx_system_restore_points_created_at ON public.system_restore_points (created_at DESC);

CREATE OR REPLACE FUNCTION public.create_restore_point(_label text, _note text DEFAULT NULL, _kind text DEFAULT 'manual')
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _id uuid;
  _payload jsonb;
  _t text;
  _rows jsonb;
  _count integer := 0;
  _tables text[] := ARRAY['products','product_prices','categories','pricing_rules','offer_items','admin_settings'];
BEGIN
  IF NOT public.is_admin_any(auth.uid()) THEN
    RAISE EXCEPTION 'غير مخوّل لإنشاء نقطة استعادة';
  END IF;

  _payload := '{}'::jsonb;
  FOREACH _t IN ARRAY _tables LOOP
    EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) FROM public.%I t', _t) INTO _rows;
    _payload := _payload || jsonb_build_object(_t, _rows);
    _count := _count + jsonb_array_length(_rows);
  END LOOP;

  INSERT INTO public.system_restore_points (label, note, kind, payload, rows_count, created_by)
  VALUES (coalesce(nullif(trim(_label), ''), 'نقطة استعادة'), _note, coalesce(_kind,'manual'), _payload, _count, auth.uid())
  RETURNING id INTO _id;

  RETURN _id;
END;
$$;

CREATE OR REPLACE FUNCTION public.restore_system_point(_id uuid)
RETURNS TABLE(restored_rows integer, safety_point uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _payload jsonb;
  _label text;
  _t text;
  _rows jsonb;
  _cols text;
  _updates text;
  _n integer;
  _total integer := 0;
  _safety uuid;
  _tables text[] := ARRAY['categories','products','product_prices','pricing_rules','offer_items','admin_settings'];
BEGIN
  IF NOT public.is_admin_any(auth.uid()) THEN
    RAISE EXCEPTION 'غير مخوّل لاستعادة النظام';
  END IF;

  SELECT payload, label INTO _payload, _label FROM public.system_restore_points WHERE id = _id;
  IF _payload IS NULL THEN
    RAISE EXCEPTION 'نقطة الاستعادة غير موجودة';
  END IF;

  _safety := public.create_restore_point('نقطة أمان قبل الاستعادة: ' || _label, NULL, 'auto');

  FOREACH _t IN ARRAY _tables LOOP
    _rows := _payload -> _t;
    CONTINUE WHEN _rows IS NULL OR jsonb_array_length(_rows) = 0;

    SELECT string_agg(format('%I', column_name), ', '),
           string_agg(format('%I = EXCLUDED.%I', column_name, column_name), ', ')
      INTO _cols, _updates
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = _t
      AND column_name IN (SELECT jsonb_object_keys(_rows -> 0));

    EXECUTE format(
      'INSERT INTO public.%I (%s) SELECT %s FROM jsonb_populate_recordset(null::public.%I, $1) ON CONFLICT (id) DO UPDATE SET %s',
      _t, _cols, _cols, _t, _updates
    ) USING _rows;

    GET DIAGNOSTICS _n = ROW_COUNT;
    _total := _total + _n;
  END LOOP;

  UPDATE public.system_restore_points
     SET restored_at = now(), restored_by = auth.uid()
   WHERE id = _id;

  PERFORM public.log_audit_event('system.restore', 'system_restore_points', _id::text,
    jsonb_build_object('label', _label, 'rows', _total, 'safety_point', _safety));

  RETURN QUERY SELECT _total, _safety;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_restore_point(_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin_any(auth.uid()) THEN
    RAISE EXCEPTION 'غير مخوّل لحذف نقطة استعادة';
  END IF;
  DELETE FROM public.system_restore_points WHERE id = _id;
END;
$$;