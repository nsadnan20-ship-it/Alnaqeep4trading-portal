-- 1) التقاط نسخة احتياطية قبل كل دفعة استيراد
CREATE OR REPLACE FUNCTION public.import_capture_snapshot(
  _job uuid,
  _table text,
  _key_cols text[],
  _keys jsonb
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _allowed text[] := ARRAY[
    'products','categories','product_prices',
    'ai_products_snapshot','ai_customers_snapshot','ai_stock_snapshot',
    'ai_sales_snapshot','ai_purchases_snapshot','ai_stock_movements_snapshot',
    'ai_supplier_obligations_snapshot','ai_customer_receivables_snapshot','ai_cashiers_snapshot'
  ];
  _cond text;
  _sql text;
  _existing jsonb;
  _n integer;
BEGIN
  IF NOT public.can_run_import(auth.uid()) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  IF NOT (_table = ANY(_allowed)) THEN
    RAISE EXCEPTION 'table_not_allowed: %', _table;
  END IF;
  IF _keys IS NULL OR jsonb_array_length(_keys) = 0 THEN
    RETURN 0;
  END IF;

  SELECT string_agg(format('t.%I::text IS NOT DISTINCT FROM (k.value->>%L)', c, c), ' AND ')
    INTO _cond
  FROM unnest(_key_cols) AS c;

  _sql := format(
    'SELECT coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb)
       FROM public.%I t
      WHERE EXISTS (SELECT 1 FROM jsonb_array_elements($1) k WHERE %s)',
    _table, _cond);

  EXECUTE _sql INTO _existing USING _keys;
  _n := jsonb_array_length(_existing);

  INSERT INTO public.import_snapshots (job_id, table_name, rows_backed_up, payload)
  VALUES (_job, _table, _n,
          jsonb_build_object('key_cols', to_jsonb(_key_cols), 'keys', _keys, 'existing', _existing));

  RETURN _n;
END;
$$;

-- 2) التراجع عن مهمة استيراد كاملة
CREATE OR REPLACE FUNCTION public.import_undo_job(_job uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _snap record;
  _cond text;
  _deleted integer := 0;
  _restored integer := 0;
  _d integer;
  _r integer;
BEGIN
  IF NOT public.can_run_import(auth.uid()) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  FOR _snap IN
    SELECT * FROM public.import_snapshots WHERE job_id = _job ORDER BY created_at DESC
  LOOP
    SELECT string_agg(format('t.%I::text IS NOT DISTINCT FROM (k.value->>%L)', c.val, c.val), ' AND ')
      INTO _cond
    FROM jsonb_array_elements_text(_snap.payload->'key_cols') AS c(val);

    EXECUTE format(
      'DELETE FROM public.%I t
        WHERE EXISTS (SELECT 1 FROM jsonb_array_elements($1) k WHERE %s)',
      _snap.table_name, _cond) USING _snap.payload->'keys';
    GET DIAGNOSTICS _d = ROW_COUNT;
    _deleted := _deleted + _d;

    EXECUTE format(
      'INSERT INTO public.%I SELECT * FROM jsonb_populate_recordset(NULL::public.%I, $1)',
      _snap.table_name, _snap.table_name) USING _snap.payload->'existing';
    GET DIAGNOSTICS _r = ROW_COUNT;
    _restored := _restored + _r;
  END LOOP;

  UPDATE public.import_jobs
     SET status = 'rolled_back', updated_at = now()
   WHERE id = _job;

  PERFORM public.log_audit_event(
    'import.undo', 'import_jobs', _job::text,
    jsonb_build_object('deleted', _deleted, 'restored', _restored));

  RETURN jsonb_build_object('deleted', _deleted, 'restored', _restored);
END;
$$;

REVOKE ALL ON FUNCTION public.import_capture_snapshot(uuid, text, text[], jsonb) FROM public, anon;
REVOKE ALL ON FUNCTION public.import_undo_job(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.import_capture_snapshot(uuid, text, text[], jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.import_undo_job(uuid) TO authenticated;