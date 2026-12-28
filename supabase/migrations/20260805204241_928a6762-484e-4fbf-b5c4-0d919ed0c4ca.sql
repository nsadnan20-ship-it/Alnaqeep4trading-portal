ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS customer_code text,
  ADD COLUMN IF NOT EXISTS account_no text,
  ADD COLUMN IF NOT EXISTS city text;

-- توليد رقم عميل تجاري تسلسلي للسجلات القائمة
CREATE SEQUENCE IF NOT EXISTS public.customer_code_seq START 1;

UPDATE public.profiles p
SET customer_code = 'C' || lpad(nextval('public.customer_code_seq')::text, 5, '0')
WHERE customer_code IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_customer_code_key
  ON public.profiles (customer_code) WHERE customer_code IS NOT NULL;

CREATE OR REPLACE FUNCTION public.set_customer_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.customer_code IS NULL OR btrim(NEW.customer_code) = '' THEN
    NEW.customer_code := 'C' || lpad(nextval('public.customer_code_seq')::text, 5, '0');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_customer_code ON public.profiles;
CREATE TRIGGER trg_set_customer_code
BEFORE INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_customer_code();