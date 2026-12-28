ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS suspended boolean NOT NULL DEFAULT false;
UPDATE public.profiles SET suspended = NOT is_active WHERE suspended <> (NOT is_active);
CREATE OR REPLACE FUNCTION public.sync_profile_suspended()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.suspended := NOT NEW.is_active;
  ELSIF NEW.suspended IS DISTINCT FROM OLD.suspended THEN
    NEW.is_active := NOT NEW.suspended;
  ELSIF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    NEW.suspended := NOT NEW.is_active;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_sync_profile_suspended ON public.profiles;
CREATE TRIGGER trg_sync_profile_suspended BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.sync_profile_suspended();