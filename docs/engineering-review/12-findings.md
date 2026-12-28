# 12 — الملاحظات (Findings)

> تسجيل فقط — بدون أي حلول مقترحة — 2026-08-01 23:33 UTC

## Potential Refactor — ملفات بلا مستوردين مباشرين

- **Potential Refactor:** `src/components/Can.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/SmartImage.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/import/ImportRunner.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/accordion.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/alert-dialog.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/alert.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/aspect-ratio.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/avatar.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/badge.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/breadcrumb.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/calendar.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/carousel.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/chart.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/checkbox.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/collapsible.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/context-menu.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/drawer.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/dropdown-menu.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/form.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/hover-card.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/input-otp.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/menubar.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/navigation-menu.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/pagination.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/popover.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/progress.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/radio-group.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/resizable.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/scroll-area.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/select.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/sidebar.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/slider.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/sonner.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/switch.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/table.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/tabs.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/textarea.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/components/ui/toggle-group.tsx` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/lib/device-guard.ts` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/lib/login-history.ts` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/lib/screen-guard.ts` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/lib/session-timeout.ts` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/lib/registry/docs.ts` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/lib/registry/index.ts` لا يظهر له مستورد ثابت.
- **Potential Refactor:** `src/lib/registry/modules.ts` لا يظهر له مستورد ثابت.

## Potential Refactor — أكواد مكررة

- **Potential Refactor:** دالة طابع زمني لاسم ملف التصدير (`stamp`/`fileDateStamp`) — موجود في: `src/routes/admin.architecture.tsx`, `src/routes/admin.settings.tsx`
- **Potential Refactor:** تحويل بيانات إلى CSV يدويًا — موجود في: `src/components/import/ImportRunner.tsx`, `src/routes/admin.ai.reports.tsx`, `src/routes/admin.ai.stock-sync.tsx`, `src/routes/admin.ai.sync.tsx`, `src/routes/admin.import-logs.tsx`, `src/routes/admin.settings.tsx`
- **Potential Refactor:** استعلام `admin_settings` من عدة صفحات — موجود في: `src/integrations/supabase/types.ts`, `src/lib/registry/pages.ts`, `src/lib/stock-status.ts`, `src/lib/theme.ts`, `src/lib/visibility.ts`, `src/routes/_shop.tsx`, `src/routes/admin.appearance.tsx`, `src/routes/admin.settings.tsx`
- **Potential Refactor:** منطق تنسيق العملة/الأرقام مكرر خارج `formatMoney` — موجود في: `src/components/LiquidityCommandCenter.tsx`, `src/components/ui/calendar.tsx`, `src/components/ui/chart.tsx`, `src/lib/order-excel.ts`, `src/lib/registry/docs.ts`, `src/routes/_shop.shop.cart.tsx`, `src/routes/_shop.shop.notifications.tsx`, `src/routes/_shop.shop.order.$id.tsx`, `src/routes/_shop.shop.orders.tsx`, `src/routes/admin.ai.alerts.tsx`, `src/routes/admin.ai.reports.tsx`, `src/routes/admin.ai.stock-sync.tsx`, `src/routes/admin.ai.sync.tsx`, `src/routes/admin.audit.tsx`, `src/routes/admin.catalog.tsx`, `src/routes/admin.customers.tsx`, `src/routes/admin.dev-ai.audit.tsx`, `src/routes/admin.devices.tsx`, `src/routes/admin.errors.tsx`, `src/routes/admin.health.tsx`, `src/routes/admin.import-logs.tsx`, `src/routes/admin.index.tsx`, `src/routes/admin.notifications.tsx`, `src/routes/admin.onyx.tsx`, `src/routes/admin.order.$id.tsx`, `src/routes/admin.orders.tsx`, `src/routes/admin.settings.tsx`

## Potential Refactor — مكونات مكررة

- **Potential Refactor:** `src/routes/admin.ai.executive.tsx` يحتوي 1081 سطر مع مكوّنات معرّفة داخليًا (غير مستخرجة إلى `src/components`).
- **Potential Refactor:** `src/routes/admin.ai.reports.tsx` يحتوي 620 سطر مع مكوّنات معرّفة داخليًا (غير مستخرجة إلى `src/components`).
- **Potential Refactor:** `src/routes/admin.catalog.tsx` يحتوي 1124 سطر مع مكوّنات معرّفة داخليًا (غير مستخرجة إلى `src/components`).
- **Potential Refactor:** `src/routes/admin.settings.tsx` يحتوي 655 سطر مع مكوّنات معرّفة داخليًا (غير مستخرجة إلى `src/components`).

## Potential Refactor — Hooks مكررة

- **Potential Refactor:** منطق قراءة `admin_settings` مطبّق في `src/lib/theme.ts` و`src/lib/visibility.ts` و`src/lib/stock-status.ts` بثلاثة hooks منفصلة بنفس النمط.

## Potential Refactor — Routes مكررة

- **Potential Refactor:** المسار `/` مُعرّف في أكثر من ملف.
- **Potential Refactor:** المسار `/admin/ai` مُعرّف في أكثر من ملف.
- **Potential Refactor:** المسار `/admin/dev-ai` مُعرّف في أكثر من ملف.
- **Potential Refactor:** المسار `/admin` مُعرّف في أكثر من ملف.
- **Potential Refactor:** المسار `/admin/ai/alerts` موجود كملف مسار لكنه غير معرّف في سجل الصفحات.
- **Potential Refactor:** المسار `/admin/ai/assistant` موجود كملف مسار لكنه غير معرّف في سجل الصفحات.
- **Potential Refactor:** المسار `/admin/ai/executive` موجود كملف مسار لكنه غير معرّف في سجل الصفحات.
- **Potential Refactor:** المسار `/admin/ai/reports` موجود كملف مسار لكنه غير معرّف في سجل الصفحات.
- **Potential Refactor:** المسار `/admin/ai/stock-sync` موجود كملف مسار لكنه غير معرّف في سجل الصفحات.
- **Potential Refactor:** المسار `/admin/ai/sync` موجود كملف مسار لكنه غير معرّف في سجل الصفحات.
- **Potential Refactor:** المسار `/admin/ai/tasks` موجود كملف مسار لكنه غير معرّف في سجل الصفحات.
- **Potential Refactor:** المسار `/admin/dev-ai/audit` موجود كملف مسار لكنه غير معرّف في سجل الصفحات.
- **Potential Refactor:** المسار `/admin/dev-ai/patches` موجود كملف مسار لكنه غير معرّف في سجل الصفحات.
- **Potential Refactor:** المسار `/admin/dev-ai/settings` موجود كملف مسار لكنه غير معرّف في سجل الصفحات.

## Potential Refactor — صلاحيات مكررة/غير مستخدمة

- **Potential Refactor:** الصلاحية `orders.view` تحكم 2 صفحات: /admin/orders, /admin/order/$id
- **Potential Refactor:** الصلاحية `settings.manage` تحكم 2 صفحات: /admin/settings, /admin/architecture
- **Potential Refactor:** الدوران `admin` و`system_admin` يملكان نفس مجموعة الصلاحيات في السجل.

## Potential Refactor — ملاحظات معمارية

- **Potential Refactor:** التحقق من الصلاحيات في الواجهة يعتمد على سجل الكود، بينما التحقق في قاعدة البيانات يعتمد على سياسات RLS ودوال `has_role`/`can_*` — مصدران منفصلان للحقيقة.
- **Potential Refactor:** 5 ملف مسار يتجاوز 400 سطر ويجمع بين جلب البيانات ومنطق العرض والحوارات في ملف واحد.
- **Potential Refactor:** الوصول للبيانات يتم مباشرة من المكوّنات عبر عميل Supabase دون طبقة data-access موحّدة.
- **Potential Refactor:** 16 مسار في لوحة التحكم بلا `head()` metadata مقابل مسارات أخرى تحتويها.
- **Potential Refactor:** جداول لقطات الذكاء الاصطناعي (`ai_*_snapshot`) تتكرر بنفس النمط الحقلي (batch_id/created_at/snapshot_date) دون جدول أساس مشترك.
- **Potential Refactor:** بعض دوال قاعدة البيانات `SECURITY DEFINER` تُنفّذ منطق أعمال (استيراد، مزامنة مخزون) بينما منطق مشابه موجود أيضًا في طبقة العميل.
- **Potential Refactor:** لا يوجد سوى ملف اختبار واحد (`src/lib/__tests__/import-upsert.idempotent.test.ts`) مقابل حجم الشيفرة الحالي.
