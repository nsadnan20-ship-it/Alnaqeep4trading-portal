# 03 — التنقل والقائمة الجانبية

> مُستخرج من سجل الوحدات والصفحات بتاريخ 2026-08-01 23:33 UTC

القائمة الجانبية تُبنى ديناميكيًا في `src/routes/admin.tsx` من `SIDEBAR_PAGES` بعد تصفيتها بصلاحيات المستخدم (`usePermissions`).

## الأقسام الرئيسية (الوحدات)

| # | الوحدة | المعرّف | المسار الأساسي | مفعّلة |
| --- | --- | --- | --- | --- |
| 1 | الرئيسية | `dashboard` | `/admin` | نعم |
| 2 | الأصناف والمخزون | `catalog` | `/admin/catalog` | نعم |
| 3 | الطلبات | `orders` | `/admin/orders` | نعم |
| 4 | العملاء | `customers` | `/admin/customers` | نعم |
| 5 | التقارير والمراقبة | `reports` | `/admin/reports` | نعم |
| 6 | الذكاء الاصطناعي | `ai` | `/admin/ai` | نعم |
| 7 | المستخدمون والصلاحيات | `users` | `/admin/users` | نعم |
| 8 | الإعدادات والمظهر | `settings` | `/admin/settings` | نعم |

## الأقسام الفرعية بترتيب الظهور

### الرئيسية

| ترتيب | الصفحة | المسار | في القائمة | الصلاحية | شارة |
| --- | --- | --- | --- | --- | --- |
| 1 | الرئيسية | `/admin` | ✔ | `dashboard.view` | — |

### الأصناف والمخزون

| ترتيب | الصفحة | المسار | في القائمة | الصلاحية | شارة |
| --- | --- | --- | --- | --- | --- |
| 2 | إدارة الأصناف | `/admin/catalog` | ✔ | `products.view` | — |
| 3 | استيراد Excel | `/admin/import` | ✔ | `import.run` | — |
| 4 | سجل الاستيراد | `/admin/import-logs` | ✔ | `import.logs.view` | — |
| 5 | تحسين الصور | `/admin/images` | ✔ | `images.optimize` | — |

### الطلبات

| ترتيب | الصفحة | المسار | في القائمة | الصلاحية | شارة |
| --- | --- | --- | --- | --- | --- |
| 6 | الطلبات | `/admin/orders` | ✔ | `orders.view` | pendingOrders |
| 7 | تفاصيل الطلب | `/admin/order/$id` | ✘ | `orders.view` | — |

### العملاء

| ترتيب | الصفحة | المسار | في القائمة | الصلاحية | شارة |
| --- | --- | --- | --- | --- | --- |
| 8 | العملاء | `/admin/customers` | ✔ | `customers.view` | — |
| 9 | إدارة أجهزة العملاء | `/admin/devices` | ✔ | `devices.manage` | deviceRequests |
| 16 | روابط الدعوة | `/admin/invites` | ✔ | `invites.manage` | — |

### التقارير والمراقبة

| ترتيب | الصفحة | المسار | في القائمة | الصلاحية | شارة |
| --- | --- | --- | --- | --- | --- |
| 11 | التقارير | `/admin/reports` | ✔ | `reports.view` | — |
| 12 | الإشعارات | `/admin/notifications` | ✔ | `notifications.view` | unreadNotifications |
| 13 | سجل العمليات | `/admin/audit` | ✔ | `audit.view` | — |
| 14 | سجل الأخطاء | `/admin/errors` | ✔ | `errors.view` | — |
| 15 | صحة النظام | `/admin/health` | ✔ | `health.view` | — |

### الذكاء الاصطناعي

| ترتيب | الصفحة | المسار | في القائمة | الصلاحية | شارة |
| --- | --- | --- | --- | --- | --- |
| 19 | الذكاء الاصطناعي | `/admin/ai` | ✔ | `ai.view` | — |
| 20 | مساعد المطور | `/admin/dev-ai` | ✔ | `devai.view` | — |
| 21 | ربط Onyx | `/admin/onyx` | ✔ | `onyx.manage` | — |

### المستخدمون والصلاحيات

| ترتيب | الصفحة | المسار | في القائمة | الصلاحية | شارة |
| --- | --- | --- | --- | --- | --- |
| 10 | المستخدمون والصلاحيات | `/admin/users` | ✔ | `users.manage` | — |

### الإعدادات والمظهر

| ترتيب | الصفحة | المسار | في القائمة | الصلاحية | شارة |
| --- | --- | --- | --- | --- | --- |
| 17 | الإعدادات | `/admin/settings` | ✔ | `settings.manage` | — |
| 18 | إعدادات مظهر التطبيق | `/admin/appearance` | ✔ | `appearance.manage` | — |
| 22 | معمارية النظام | `/admin/architecture` | ✔ | `settings.manage` | — |

## جميع روابط التنقل في التطبيق

| المسار | الملف | التخطيط |
| --- | --- | --- |
| `(root layout)` | `src/routes/__root.tsx` | root |
| `/` | `src/routes/_shop.tsx` | shop |
| `/` | `src/routes/index.tsx` | root |
| `/admin` | `src/routes/admin.index.tsx` | admin |
| `/admin` | `src/routes/admin.tsx` | admin |
| `/admin/ai` | `src/routes/admin.ai.index.tsx` | admin |
| `/admin/ai` | `src/routes/admin.ai.tsx` | admin |
| `/admin/ai/alerts` | `src/routes/admin.ai.alerts.tsx` | admin |
| `/admin/ai/assistant` | `src/routes/admin.ai.assistant.tsx` | admin |
| `/admin/ai/executive` | `src/routes/admin.ai.executive.tsx` | admin |
| `/admin/ai/reports` | `src/routes/admin.ai.reports.tsx` | admin |
| `/admin/ai/stock-sync` | `src/routes/admin.ai.stock-sync.tsx` | admin |
| `/admin/ai/sync` | `src/routes/admin.ai.sync.tsx` | admin |
| `/admin/ai/tasks` | `src/routes/admin.ai.tasks.tsx` | admin |
| `/admin/appearance` | `src/routes/admin.appearance.tsx` | admin |
| `/admin/architecture` | `src/routes/admin.architecture.tsx` | admin |
| `/admin/audit` | `src/routes/admin.audit.tsx` | admin |
| `/admin/catalog` | `src/routes/admin.catalog.tsx` | admin |
| `/admin/customers` | `src/routes/admin.customers.tsx` | admin |
| `/admin/dev-ai` | `src/routes/admin.dev-ai.index.tsx` | admin |
| `/admin/dev-ai` | `src/routes/admin.dev-ai.tsx` | admin |
| `/admin/dev-ai/audit` | `src/routes/admin.dev-ai.audit.tsx` | admin |
| `/admin/dev-ai/patches` | `src/routes/admin.dev-ai.patches.tsx` | admin |
| `/admin/dev-ai/settings` | `src/routes/admin.dev-ai.settings.tsx` | admin |
| `/admin/devices` | `src/routes/admin.devices.tsx` | admin |
| `/admin/errors` | `src/routes/admin.errors.tsx` | admin |
| `/admin/health` | `src/routes/admin.health.tsx` | admin |
| `/admin/images` | `src/routes/admin.images.tsx` | admin |
| `/admin/import` | `src/routes/admin.import.tsx` | admin |
| `/admin/import-logs` | `src/routes/admin.import-logs.tsx` | admin |
| `/admin/invites` | `src/routes/admin.invites.tsx` | admin |
| `/admin/notifications` | `src/routes/admin.notifications.tsx` | admin |
| `/admin/onyx` | `src/routes/admin.onyx.tsx` | admin |
| `/admin/order/$id` | `src/routes/admin.order.$id.tsx` | admin |
| `/admin/orders` | `src/routes/admin.orders.tsx` | admin |
| `/admin/reports` | `src/routes/admin.reports.tsx` | admin |
| `/admin/settings` | `src/routes/admin.settings.tsx` | admin |
| `/admin/users` | `src/routes/admin.users.tsx` | admin |
| `/api/public/onyx/ingest` | `src/routes/api/public/onyx.ingest.ts` | api |
| `/auth` | `src/routes/auth.tsx` | root |
| `/bootstrap-admin` | `src/routes/bootstrap-admin.tsx` | root |
| `/demo` | `src/routes/demo.tsx` | root |
| `/join/$tier` | `src/routes/join.$tier.tsx` | root |
| `/reset-password` | `src/routes/reset-password.tsx` | root |
| `/setup-owner` | `src/routes/setup-owner.tsx` | root |
| `/shop` | `src/routes/_shop.shop.index.tsx` | shop |
| `/shop/cart` | `src/routes/_shop.shop.cart.tsx` | shop |
| `/shop/category/$id` | `src/routes/_shop.shop.category.$id.tsx` | shop |
| `/shop/notifications` | `src/routes/_shop.shop.notifications.tsx` | shop |
| `/shop/order/$id` | `src/routes/_shop.shop.order.$id.tsx` | shop |
| `/shop/orders` | `src/routes/_shop.shop.orders.tsx` | shop |
| `/shop/product/$id` | `src/routes/_shop.shop.product.$id.tsx` | shop |
| `/shop/profile` | `src/routes/_shop.shop.profile.tsx` | shop |
| `/shop/search` | `src/routes/_shop.shop.search.tsx` | shop |
