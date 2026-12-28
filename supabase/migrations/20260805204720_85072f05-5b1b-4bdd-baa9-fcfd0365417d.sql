ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS customer_group text,
  ADD COLUMN IF NOT EXISTS last_deal_date date;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_customer_code_key ON public.profiles (customer_code) WHERE customer_code IS NOT NULL;