-- ============ المرحلة 4: Outbox + الطوابير + البحث والفهرسة ============
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------- 1) Transactional Outbox ----------
CREATE TABLE IF NOT EXISTS public.outbox_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key TEXT NOT NULL UNIQUE,
  queue TEXT NOT NULL,
  topic TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 5,
  available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_until TIMESTAMPTZ,
  locked_by TEXT,
  last_error TEXT,
  dead_reason TEXT,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT outbox_status_chk CHECK (status IN ('pending','processing','done','dead')),
  CONSTRAINT outbox_queue_chk CHECK (queue IN ('import','analytics','forecast','ai','export'))
);

CREATE INDEX IF NOT EXISTS outbox_claim_idx
  ON public.outbox_events (queue, status, available_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS outbox_stuck_idx
  ON public.outbox_events (locked_until) WHERE status = 'processing';

GRANT SELECT ON public.outbox_events TO authenticated;
GRANT ALL ON public.outbox_events TO service_role;
ALTER TABLE public.outbox_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read outbox" ON public.outbox_events
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));

CREATE TABLE IF NOT EXISTS public.outbox_consumptions (
  event_id UUID NOT NULL REFERENCES public.outbox_events(id) ON DELETE CASCADE,
  consumer TEXT NOT NULL,
  result JSONB,
  consumed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, consumer)
);
GRANT SELECT ON public.outbox_consumptions TO authenticated;
GRANT ALL ON public.outbox_consumptions TO service_role;
ALTER TABLE public.outbox_consumptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read consumptions" ON public.outbox_consumptions
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));

-- إصدار حدث داخل نفس معاملة العملية (مفتاح فريد يمنع الازدواج)
CREATE OR REPLACE FUNCTION public.outbox_emit(
  _queue TEXT, _topic TEXT, _event_key TEXT, _payload JSONB DEFAULT '{}'::jsonb, _max_attempts INT DEFAULT 5)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id UUID;
BEGIN
  INSERT INTO outbox_events(queue, topic, event_key, payload, max_attempts)
  VALUES (_queue, _topic, _event_key, COALESCE(_payload,'{}'::jsonb), GREATEST(1,_max_attempts))
  ON CONFLICT (event_key) DO NOTHING
  RETURNING id INTO _id;
  IF _id IS NULL THEN SELECT id INTO _id FROM outbox_events WHERE event_key = _event_key; END IF;
  RETURN _id;
END; $$;

-- سحب دفعة بأمان (SKIP LOCKED) مع عقد إيجار زمني
CREATE OR REPLACE FUNCTION public.outbox_claim(
  _queue TEXT, _limit INT DEFAULT 10, _lease_seconds INT DEFAULT 60, _worker TEXT DEFAULT NULL)
RETURNS SETOF public.outbox_events LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (public.is_staff(auth.uid()) OR auth.uid() IS NULL) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY
  WITH picked AS (
    SELECT e.id FROM outbox_events e
     WHERE e.queue = _queue AND e.status = 'pending' AND e.available_at <= now()
     ORDER BY e.available_at ASC
     LIMIT GREATEST(1, LEAST(_limit, 100))
     FOR UPDATE SKIP LOCKED
  )
  UPDATE outbox_events o
     SET status = 'processing',
         attempts = o.attempts + 1,
         locked_until = now() + make_interval(secs => GREATEST(5,_lease_seconds)),
         locked_by = COALESCE(_worker, 'worker'),
         updated_at = now()
    FROM picked WHERE o.id = picked.id
  RETURNING o.*;
END; $$;

-- تأكيد المعالجة: مُحصّن ضد التكرار عبر سجل الاستهلاك
CREATE OR REPLACE FUNCTION public.outbox_ack(_id UUID, _consumer TEXT, _result JSONB DEFAULT NULL)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _fresh BOOLEAN;
BEGIN
  INSERT INTO outbox_consumptions(event_id, consumer, result)
  VALUES (_id, _consumer, _result)
  ON CONFLICT (event_id, consumer) DO NOTHING;
  GET DIAGNOSTICS _fresh = ROW_COUNT;
  UPDATE outbox_events SET status='done', processed_at=now(), locked_until=NULL,
         locked_by=NULL, last_error=NULL, updated_at=now()
   WHERE id=_id;
  RETURN _fresh; -- true = أول معالجة فعلية، false = تسليم مكرر تم تجاهله
END; $$;

-- فشل: تأخير تصاعدي ثم DLQ
CREATE OR REPLACE FUNCTION public.outbox_fail(_id UUID, _error TEXT, _base_delay_seconds INT DEFAULT 15)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _e RECORD; _delay INT;
BEGIN
  SELECT * INTO _e FROM outbox_events WHERE id=_id;
  IF _e.id IS NULL THEN RETURN 'missing'; END IF;
  IF _e.attempts >= _e.max_attempts THEN
    UPDATE outbox_events SET status='dead', dead_reason=_error, last_error=_error,
           locked_until=NULL, locked_by=NULL, updated_at=now() WHERE id=_id;
    RETURN 'dead';
  END IF;
  _delay := GREATEST(1,_base_delay_seconds) * POWER(2, GREATEST(0,_e.attempts-1))::INT;
  UPDATE outbox_events SET status='pending', last_error=_error, locked_until=NULL, locked_by=NULL,
         available_at = now() + make_interval(secs => _delay), updated_at=now() WHERE id=_id;
  RETURN 'retry';
END; $$;

-- تعافي الأحداث العالقة بعد انقطاع/إعادة تشغيل
CREATE OR REPLACE FUNCTION public.outbox_recover_stuck()
RETURNS TABLE(recovered INT, dead INT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _r INT; _d INT;
BEGIN
  WITH expired AS (
    SELECT id, attempts, max_attempts FROM outbox_events
     WHERE status='processing' AND locked_until IS NOT NULL AND locked_until < now()
  ), to_dead AS (
    UPDATE outbox_events o SET status='dead', dead_reason='lease_expired_max_attempts',
           locked_until=NULL, locked_by=NULL, updated_at=now()
      FROM expired x WHERE o.id=x.id AND x.attempts >= x.max_attempts RETURNING o.id
  ), to_retry AS (
    UPDATE outbox_events o SET status='pending', available_at=now(), locked_until=NULL,
           locked_by=NULL, last_error='lease_expired', updated_at=now()
      FROM expired x WHERE o.id=x.id AND x.attempts < x.max_attempts RETURNING o.id
  )
  SELECT (SELECT count(*) FROM to_retry), (SELECT count(*) FROM to_dead) INTO _r, _d;
  recovered := _r; dead := _d; RETURN NEXT;
END; $$;

CREATE OR REPLACE FUNCTION public.outbox_stats()
RETURNS TABLE(queue TEXT, status TEXT, count BIGINT, oldest TIMESTAMPTZ)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.queue, e.status, count(*), min(e.created_at)
    FROM outbox_events e GROUP BY 1,2 ORDER BY 1,2;
$$;

GRANT EXECUTE ON FUNCTION public.outbox_emit(TEXT,TEXT,TEXT,JSONB,INT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.outbox_claim(TEXT,INT,INT,TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.outbox_ack(UUID,TEXT,JSONB) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.outbox_fail(UUID,TEXT,INT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.outbox_recover_stuck() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.outbox_stats() TO authenticated, service_role;

-- ---------- 2) إصدار الأحداث داخل معاملات العمليات ----------
CREATE OR REPLACE FUNCTION public.trg_outbox_order_events()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM outbox_emit('export','order.created','order.created:'||NEW.id::text,
      jsonb_build_object('order_id',NEW.id,'user_id',NEW.user_id,'total',NEW.total));
    PERFORM outbox_emit('analytics','order.created.analytics','order.created.analytics:'||NEW.id::text,
      jsonb_build_object('order_id',NEW.id));
  ELSIF TG_OP='UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM outbox_emit('export','order.status_changed',
      'order.status:'||NEW.id::text||':'||NEW.status::text,
      jsonb_build_object('order_id',NEW.id,'status',NEW.status,'user_id',NEW.user_id));
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_outbox_orders ON public.orders;
CREATE TRIGGER trg_outbox_orders AFTER INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.trg_outbox_order_events();

CREATE OR REPLACE FUNCTION public.trg_outbox_price_change()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM outbox_emit('analytics','price.changed','price.changed:'||NEW.id::text,
    jsonb_build_object('product_id',NEW.product_id,'tier',NEW.tier,'new_price',NEW.new_price));
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_outbox_price_change ON public.price_change_log;
CREATE TRIGGER trg_outbox_price_change AFTER INSERT ON public.price_change_log
  FOR EACH ROW EXECUTE FUNCTION public.trg_outbox_price_change();

CREATE OR REPLACE FUNCTION public.trg_outbox_import_job()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('completed','failed','cancelled') THEN
    PERFORM outbox_emit('analytics','import.finished','import.finished:'||NEW.id::text||':'||NEW.status,
      jsonb_build_object('job_id',NEW.id,'table',NEW.table_name,'status',NEW.status,
                         'rows_inserted',NEW.rows_inserted,'rows_updated',NEW.rows_updated));
    PERFORM outbox_emit('forecast','import.reforecast','import.reforecast:'||NEW.id::text||':'||NEW.status,
      jsonb_build_object('job_id',NEW.id,'table',NEW.table_name));
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_outbox_import_job ON public.import_jobs;
CREATE TRIGGER trg_outbox_import_job AFTER UPDATE ON public.import_jobs
  FOR EACH ROW EXECUTE FUNCTION public.trg_outbox_import_job();

-- ---------- 3) التطبيع العربي وفهرسة البحث ----------
CREATE OR REPLACE FUNCTION public.ar_normalize(_t TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT btrim(regexp_replace(
    translate(
      regexp_replace(lower(coalesce(_t,'')), '[\u064B-\u065F\u0670\u0640]', '', 'g'),
      'أإآٱىئؤةًٍَُِ٠١٢٣٤٥٦٧٨٩',
      'اااايياه          0123456789'),
    '\s+', ' ', 'g'));
$$;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS search_norm TEXT,
  ADD COLUMN IF NOT EXISTS search_index_version INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS normalization_version INT NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.search_index_meta (
  id INT PRIMARY KEY DEFAULT 1,
  search_index_version INT NOT NULL DEFAULT 1,
  normalization_version INT NOT NULL DEFAULT 1,
  last_reindex_at TIMESTAMPTZ,
  CONSTRAINT search_index_meta_singleton CHECK (id = 1)
);
INSERT INTO public.search_index_meta(id) VALUES (1) ON CONFLICT DO NOTHING;
GRANT SELECT ON public.search_index_meta TO authenticated, anon;
GRANT ALL ON public.search_index_meta TO service_role;
ALTER TABLE public.search_index_meta ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read search meta" ON public.search_index_meta FOR SELECT TO authenticated, anon USING (true);

CREATE OR REPLACE FUNCTION public.products_fill_search_norm()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE _v INT; _n INT;
BEGIN
  SELECT search_index_version, normalization_version INTO _v, _n FROM search_index_meta WHERE id=1;
  NEW.search_norm := public.ar_normalize(
    coalesce(NEW.name,'')||' '||coalesce(NEW.description,'')||' '||
    coalesce(NEW.sku,'')||' '||coalesce(NEW.barcode,''));
  NEW.search_index_version := COALESCE(_v,1);
  NEW.normalization_version := COALESCE(_n,1);
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_products_search_norm ON public.products;
CREATE TRIGGER trg_products_search_norm BEFORE INSERT OR UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.products_fill_search_norm();

UPDATE public.products SET updated_at = updated_at WHERE search_norm IS NULL;

CREATE INDEX IF NOT EXISTS products_search_norm_trgm ON public.products USING gin (search_norm gin_trgm_ops);
CREATE INDEX IF NOT EXISTS products_sku_idx ON public.products (sku);
CREATE INDEX IF NOT EXISTS products_reindex_idx ON public.products (search_index_version);

-- إعادة فهرسة تدريجية في الخلفية دون تعطيل
CREATE OR REPLACE FUNCTION public.reindex_search(_batch INT DEFAULT 500)
RETURNS TABLE(reindexed INT, remaining BIGINT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _v INT; _n INT; _c INT;
BEGIN
  IF NOT public.is_staff(auth.uid()) AND auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT search_index_version, normalization_version INTO _v, _n FROM search_index_meta WHERE id=1;
  WITH todo AS (
    SELECT id FROM products
     WHERE search_index_version <> _v OR normalization_version <> _n OR search_norm IS NULL
     LIMIT GREATEST(1, LEAST(_batch, 5000))
  )
  UPDATE products p SET updated_at = p.updated_at FROM todo t WHERE p.id = t.id;
  GET DIAGNOSTICS _c = ROW_COUNT;
  UPDATE search_index_meta SET last_reindex_at = now() WHERE id=1;
  reindexed := _c;
  SELECT count(*) INTO remaining FROM products
    WHERE search_index_version <> _v OR normalization_version <> _n OR search_norm IS NULL;
  RETURN NEXT;
END; $$;
GRANT EXECUTE ON FUNCTION public.reindex_search(INT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.ar_normalize(TEXT) TO authenticated, anon, service_role;

-- بحث محسّن: مطابقة رقم الصنف الدقيقة ثم البادئة ثم التقريبي
CREATE OR REPLACE FUNCTION public.search_products(_q TEXT)
RETURNS SETOF public.products
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH q AS (SELECT public.ar_normalize(_q) AS n, btrim(coalesce(_q,'')) AS raw)
  SELECT p.* FROM products p, q
   WHERE p.deleted_at IS NULL AND p.is_active
     AND q.n <> ''
     AND (
       p.sku = q.raw OR p.barcode = q.raw
       OR public.ar_normalize(p.sku) = q.n
       OR p.search_norm LIKE q.n || '%'
       OR p.search_norm LIKE '% ' || q.n || '%'
       OR (length(q.n) >= 3 AND p.search_norm % q.n)
     )
   ORDER BY
     (p.sku = q.raw OR p.barcode = q.raw) DESC,
     (p.search_norm LIKE q.n || '%') DESC,
     similarity(p.search_norm, q.n) DESC,
     p.name ASC
   LIMIT 200;
$$;