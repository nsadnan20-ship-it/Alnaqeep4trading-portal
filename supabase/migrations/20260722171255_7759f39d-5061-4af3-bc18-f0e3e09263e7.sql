
-- Backfill missing profiles for existing auth users (profiles table was cleared but auth users remain)
INSERT INTO public.profiles (id, full_name, shop_name, phone, tier, is_approved, is_active)
SELECT
  u.id,
  COALESCE(u.raw_user_meta_data->>'full_name', 'مستخدم') AS full_name,
  u.raw_user_meta_data->>'shop_name' AS shop_name,
  COALESCE(u.raw_user_meta_data->>'phone', u.email, u.id::text) AS phone,
  COALESCE(
    NULLIF(u.raw_user_meta_data->>'tier','')::public.customer_tier,
    CASE WHEN public.has_role(u.id, 'admin') THEN 'wholesale_wholesale'::public.customer_tier
         ELSE 'retail'::public.customer_tier END
  ) AS tier,
  true AS is_approved,
  true AS is_active
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL
ON CONFLICT (id) DO NOTHING;
