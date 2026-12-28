
ALTER TABLE public.admin_settings ADD COLUMN IF NOT EXISTS daily_offer TEXT;
UPDATE public.admin_settings SET whatsapp_number = '9677776832', store_name = 'بوابة العامري للمواد الغذائية' WHERE id = 1;
INSERT INTO public.admin_settings (id, whatsapp_number, store_name) VALUES (1, '9677776832', 'بوابة العامري للمواد الغذائية') ON CONFLICT (id) DO NOTHING;
