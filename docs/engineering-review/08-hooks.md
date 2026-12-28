# 08 — الخطافات (Hooks)

> 7 — 2026-08-01 23:33 UTC

## `use-auth`

- **الملف:** `src/hooks/use-auth.tsx`
- **الوظيفة:** جلسة المستخدم، الأدوار (app_role)، تسجيل الدخول/الخروج، حراسة الجهاز
- **عدد الاستخدامات:** 27
- **الصفحات/الملفات المستخدمة:** `src/components/AdminGlobalSearch.tsx`, `src/hooks/use-permissions.tsx`, `src/lib/registry/docs.ts`, `src/lib/registry/pages.ts`, `src/lib/registry/permissions.ts`, `src/lib/tiers.ts`, `src/routes/__root.tsx`, `src/routes/_shop.shop.cart.tsx`, `src/routes/_shop.shop.notifications.tsx`, `src/routes/_shop.shop.order.$id.tsx`, `src/routes/_shop.shop.orders.tsx`, `src/routes/_shop.shop.profile.tsx`, `src/routes/_shop.tsx`, `src/routes/admin.ai.tsx`, `src/routes/admin.catalog.tsx`, `src/routes/admin.customers.tsx`, `src/routes/admin.dev-ai.tsx`, `src/routes/admin.devices.tsx`, `src/routes/admin.notifications.tsx`, `src/routes/admin.reports.tsx`, `src/routes/admin.settings.tsx`, `src/routes/admin.tsx`, `src/routes/admin.users.tsx`, `src/routes/auth.tsx`, `src/routes/bootstrap-admin.tsx`, `src/routes/index.tsx`, `src/routes/join.$tier.tsx`

## `use-cart`

- **الملف:** `src/hooks/use-cart.tsx`
- **الوظيفة:** سلة المشتريات للعميل مع التخزين المحلي
- **عدد الاستخدامات:** 6
- **الصفحات/الملفات المستخدمة:** `src/routes/__root.tsx`, `src/routes/_shop.shop.cart.tsx`, `src/routes/_shop.shop.index.tsx`, `src/routes/_shop.shop.orders.tsx`, `src/routes/_shop.shop.product.$id.tsx`, `src/routes/_shop.tsx`

## `use-mobile`

- **الملف:** `src/hooks/use-mobile.tsx`
- **الوظيفة:** كشف عرض الشاشة (نقطة كسر الجوال)
- **عدد الاستخدامات:** 1
- **الصفحات/الملفات المستخدمة:** `src/components/ui/sidebar.tsx`

## `use-permissions`

- **الملف:** `src/hooks/use-permissions.tsx`
- **الوظيفة:** حساب صلاحيات المستخدم من السجل المركزي وتصفية صفحات القائمة
- **عدد الاستخدامات:** 2
- **الصفحات/الملفات المستخدمة:** `src/components/Can.tsx`, `src/routes/admin.tsx`

## `theme (hooks داخل مكتبة)`

- **الملف:** `src/lib/theme.ts`
- **الوظيفة:** useAppearanceSettings / useApplyAppTheme — قراءة وتطبيق ثيم التطبيق
- **عدد الاستخدامات:** 2
- **الصفحات/الملفات المستخدمة:** `src/routes/__root.tsx`, `src/routes/admin.appearance.tsx`

## `visibility (hooks داخل مكتبة)`

- **الملف:** `src/lib/visibility.ts`
- **الوظيفة:** useVisibility — قواعد إظهار الأصناف للعميل
- **عدد الاستخدامات:** 4
- **الصفحات/الملفات المستخدمة:** `src/routes/_shop.shop.category.$id.tsx`, `src/routes/_shop.shop.index.tsx`, `src/routes/_shop.shop.product.$id.tsx`, `src/routes/_shop.shop.search.tsx`

## `stock-status (hooks داخل مكتبة)`

- **الملف:** `src/lib/stock-status.ts`
- **الوظيفة:** useLowStockSettings — حدود المخزون المنخفض
- **عدد الاستخدامات:** 2
- **الصفحات/الملفات المستخدمة:** `src/routes/_shop.shop.index.tsx`, `src/routes/_shop.shop.product.$id.tsx`

