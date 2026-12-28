# 02 — صفحات لوحة التحكم

> عدد الصفحات في السجل: 22 — مُستخرج من `src/lib/registry/pages.ts` بتاريخ 2026-08-01 23:33 UTC

## الذكاء الاصطناعي — `/admin/ai`

- **المعرّف:** `ai`
- **الوحدة:** الذكاء الاصطناعي (`ai`)
- **ملف المسار:** `src/routes/admin.ai.index.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** لوحة الذكاء الاصطناعي: تقارير، تنبيهات، مهام، مساعد، سيولة
- **الصلاحية:** `ai.view` — عرض لوحة الذكاء الاصطناعي
- **الأدوار المسموح لها:** system_admin, admin
- **العمليات:** view, sync, export
- **مصدر البيانات:** جداول ai_* + منصة التطوير AI
- **الجداول:** ai_sync_batches, ai_products_snapshot, ai_stock_snapshot, ai_sales_snapshot, ai_purchases_snapshot, ai_stock_movements_snapshot, ai_supplier_obligations_snapshot, ai_customer_receivables_snapshot, ai_cashiers_snapshot, ai_alerts, ai_tasks, ai_assistant_messages
- **APIs:** ai-assistant.functions.ts, liquidity.functions.ts, rpc:ai_liquidity_kpis, rpc:ai_inventory_turnover
- **المكونات:** LiquidityCommandCenter
- **الظهور في القائمة الجانبية:** نعم (ترتيب 19)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 0
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** لا
- **حجم الملف:** 216 سطر

## مساعد المطور — `/admin/dev-ai`

- **المعرّف:** `dev-ai`
- **الوحدة:** الذكاء الاصطناعي (`ai`)
- **ملف المسار:** `src/routes/admin.dev-ai.index.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** منصة الذكاء الاصطناعي للمطور: مقترحات تعديل، فحص أمان، PRs
- **الصلاحية:** `devai.view` — منصة مساعد المطور
- **الأدوار المسموح لها:** system_admin, admin
- **العمليات:** view, create, approve, reject
- **مصدر البيانات:** Supabase + GitHub
- **الجداول:** dev_ai_conversations, dev_ai_messages, dev_ai_patches, dev_ai_settings, dev_ai_audit
- **APIs:** dev-ai.functions.ts
- **المكونات:** —
- **الظهور في القائمة الجانبية:** نعم (ترتيب 20)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 6
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** لا
- **حجم الملف:** 210 سطر

## ربط Onyx — `/admin/onyx`

- **المعرّف:** `onyx`
- **الوحدة:** الذكاء الاصطناعي (`ai`)
- **ملف المسار:** `src/routes/admin.onyx.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** إعداد التكامل مع Onyx Pro ومتابعة سجل المزامنة
- **الصلاحية:** `onyx.manage` — إدارة ربط Onyx
- **الأدوار المسموح لها:** system_admin, admin
- **العمليات:** view, edit, sync
- **مصدر البيانات:** Onyx Pro
- **الجداول:** onyx_config, onyx_sync_log
- **APIs:** onyx-admin.functions.ts, /api/public/onyx
- **المكونات:** —
- **الظهور في القائمة الجانبية:** نعم (ترتيب 21)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 4
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** لا
- **حجم الملف:** 256 سطر

## إدارة الأصناف — `/admin/catalog`

- **المعرّف:** `catalog`
- **الوحدة:** الأصناف والمخزون (`catalog`)
- **ملف المسار:** `src/routes/admin.catalog.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** الأصناف والتصنيفات الرئيسية والفرعية والأسعار والمخزون والصور
- **الصلاحية:** `products.view` — عرض الأصناف
- **الأدوار المسموح لها:** system_admin, admin, manager, warehouse, accountant
- **العمليات:** view, create, edit, delete, export, import
- **مصدر البيانات:** Supabase (client)
- **الجداول:** products, categories, product_prices
- **APIs:** storage:product-images
- **المكونات:** admin.catalog.tsx, SmartImage
- **الظهور في القائمة الجانبية:** نعم (ترتيب 2)
- **شارة (Badge):** —
- **حالة التحميل:** جارٍ التحميل
- **حالة الخطأ:** toast خطأ
- **الحالة الفارغة:** لا توجد أصناف

- **الأزرار (عدد عناصر الأزرار في الملف):** 46
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** نعم
- **فلاتر:** نعم
- **حجم الملف:** 1124 سطر

## استيراد Excel — `/admin/import`

- **المعرّف:** `import`
- **الوحدة:** الأصناف والمخزون (`catalog`)
- **ملف المسار:** `src/routes/admin.import.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** محرك الاستيراد الموحّد (Idempotent) للأصناف والبيانات
- **الصلاحية:** `import.run` — تشغيل الاستيراد
- **الأدوار المسموح لها:** system_admin, admin
- **العمليات:** view, import, run
- **مصدر البيانات:** ملفات Excel/CSV/PDF
- **الجداول:** import_jobs, import_job_rows, import_locks, import_snapshots, products, categories, product_prices
- **APIs:** rpc:import_upsert_chunk, rpc:import_acquire_lock, rpc:import_job_finalize
- **المكونات:** components/import/ImportRunner.tsx, lib/import-upsert.ts
- **الظهور في القائمة الجانبية:** نعم (ترتيب 3)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 2
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** نعم
- **حجم الملف:** 209 سطر

## سجل الاستيراد — `/admin/import-logs`

- **المعرّف:** `import-logs`
- **الوحدة:** الأصناف والمخزون (`catalog`)
- **ملف المسار:** `src/routes/admin.import-logs.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** سجل مهام الاستيراد ونتائجها والصفوف المرفوضة
- **الصلاحية:** `import.logs.view` — عرض سجل الاستيراد
- **الأدوار المسموح لها:** system_admin, admin
- **العمليات:** view, export
- **مصدر البيانات:** Supabase
- **الجداول:** import_jobs, import_job_rows
- **APIs:** —
- **المكونات:** —
- **الظهور في القائمة الجانبية:** نعم (ترتيب 4)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 4
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** نعم
- **حجم الملف:** 239 سطر

## تحسين الصور — `/admin/images`

- **المعرّف:** `images`
- **الوحدة:** الأصناف والمخزون (`catalog`)
- **ملف المسار:** `src/routes/admin.images.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** تحويل وضغط صور الأصناف تلقائيًا (WebP/AVIF)
- **الصلاحية:** `images.optimize` — تحسين الصور
- **الأدوار المسموح لها:** system_admin, admin, manager, warehouse, accountant
- **العمليات:** view, run, optimize
- **مصدر البيانات:** Supabase Storage
- **الجداول:** products, categories
- **APIs:** storage:product-images
- **المكونات:** lib/image-optimize.ts
- **الظهور في القائمة الجانبية:** نعم (ترتيب 5)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 3
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** لا
- **حجم الملف:** 143 سطر

## العملاء — `/admin/customers`

- **المعرّف:** `customers`
- **الوحدة:** العملاء (`customers`)
- **ملف المسار:** `src/routes/admin.customers.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** حسابات العملاء واعتمادها وأرشفتها وإنشاء عملاء جدد
- **الصلاحية:** `customers.view` — عرض العملاء
- **الأدوار المسموح لها:** system_admin, admin, manager, warehouse, accountant, customer_manager
- **العمليات:** view, create, edit, approve, reject
- **مصدر البيانات:** Supabase
- **الجداول:** profiles, user_roles, orders
- **APIs:** rpc:archive_user, rpc:restore_user, admin-create-customer.functions.ts
- **المكونات:** —
- **الظهور في القائمة الجانبية:** نعم (ترتيب 8)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 21
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** نعم
- **فلاتر:** نعم
- **حجم الملف:** 395 سطر

## إدارة أجهزة العملاء — `/admin/devices`

- **المعرّف:** `devices`
- **الوحدة:** العملاء (`customers`)
- **ملف المسار:** `src/routes/admin.devices.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** اعتماد أو رفض طلبات تغيير الجهاز وفك الارتباط
- **الصلاحية:** `devices.manage` — إدارة أجهزة العملاء
- **الأدوار المسموح لها:** system_admin, admin, customer_manager
- **العمليات:** view, approve, reject, delete
- **مصدر البيانات:** Supabase
- **الجداول:** device_change_requests, user_devices
- **APIs:** rpc:decide_device_request, rpc:unbind_user_device
- **المكونات:** —
- **الظهور في القائمة الجانبية:** نعم (ترتيب 9)
- **شارة (Badge):** deviceRequests
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 3
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** نعم
- **حجم الملف:** 192 سطر

## روابط الدعوة — `/admin/invites`

- **المعرّف:** `invites`
- **الوحدة:** العملاء (`customers`)
- **ملف المسار:** `src/routes/admin.invites.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** روابط تسجيل العملاء حسب الفئة
- **الصلاحية:** `invites.manage` — إدارة روابط الدعوة
- **الأدوار المسموح لها:** system_admin, admin
- **العمليات:** view, create
- **مصدر البيانات:** ثابت + إعدادات
- **الجداول:** admin_settings
- **APIs:** —
- **المكونات:** —
- **الظهور في القائمة الجانبية:** نعم (ترتيب 16)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 1
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** لا
- **حجم الملف:** 52 سطر

## الرئيسية — `/admin`

- **المعرّف:** `dashboard`
- **الوحدة:** الرئيسية (`dashboard`)
- **ملف المسار:** `src/routes/admin.index.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** مؤشرات سريعة وروابط مختصرة لأقسام اللوحة
- **الصلاحية:** `dashboard.view` — عرض الرئيسية
- **الأدوار المسموح لها:** system_admin, admin, manager, warehouse, accountant, customer_manager
- **العمليات:** view
- **مصدر البيانات:** Supabase (client)
- **الجداول:** orders, products, profiles, notifications
- **APIs:** —
- **المكونات:** admin.index.tsx
- **الظهور في القائمة الجانبية:** نعم (ترتيب 1)
- **شارة (Badge):** —
- **حالة التحميل:** هيكل تحميل
- **حالة الخطأ:** toast خطأ
- **الحالة الفارغة:** بطاقات صفرية

- **الأزرار (عدد عناصر الأزرار في الملف):** 0
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** لا
- **حجم الملف:** 70 سطر

## الطلبات — `/admin/orders`

- **المعرّف:** `orders`
- **الوحدة:** الطلبات (`orders`)
- **ملف المسار:** `src/routes/admin.orders.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** متابعة الطلبات عبر مراحلها واعتمادها أو رفضها وتصديرها
- **الصلاحية:** `orders.view` — عرض الطلبات
- **الأدوار المسموح لها:** system_admin, admin, manager, warehouse, accountant
- **العمليات:** view, edit, approve, reject, export
- **مصدر البيانات:** Supabase + Realtime
- **الجداول:** orders, order_items, order_status_history, notifications
- **APIs:** rpc:create_order
- **المكونات:** admin.orders.tsx, OrderProgress, lib/order-excel.ts
- **الظهور في القائمة الجانبية:** نعم (ترتيب 6)
- **شارة (Badge):** pendingOrders
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 1
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** نعم
- **حجم الملف:** 141 سطر

## تفاصيل الطلب — `/admin/order/$id`

- **المعرّف:** `order-detail`
- **الوحدة:** الطلبات (`orders`)
- **ملف المسار:** `src/routes/admin.order.$id.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** عرض الطلب وتفاصيل الأصناف والفاتورة وتصدير Onyx Pro
- **الصلاحية:** `orders.view` — عرض الطلبات
- **الأدوار المسموح لها:** system_admin, admin, manager, warehouse, accountant
- **العمليات:** view, edit, approve, reject, export
- **مصدر البيانات:** Supabase
- **الجداول:** orders, order_items, order_status_history
- **APIs:** —
- **المكونات:** admin.order.$id.tsx
- **الظهور في القائمة الجانبية:** لا (ترتيب 7)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 8
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** نعم
- **حجم الملف:** 296 سطر

## التقارير — `/admin/reports`

- **المعرّف:** `reports`
- **الوحدة:** التقارير والمراقبة (`reports`)
- **ملف المسار:** `src/routes/admin.reports.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** تقارير المبيعات والطلبات والعملاء والأصناف
- **الصلاحية:** `reports.view` — عرض التقارير
- **الأدوار المسموح لها:** system_admin, admin, manager, warehouse, accountant
- **العمليات:** view, export
- **مصدر البيانات:** Supabase
- **الجداول:** orders, order_items, products, profiles
- **APIs:** —
- **المكونات:** —
- **الظهور في القائمة الجانبية:** نعم (ترتيب 11)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 1
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** لا
- **حجم الملف:** 160 سطر

## الإشعارات — `/admin/notifications`

- **المعرّف:** `notifications`
- **الوحدة:** التقارير والمراقبة (`reports`)
- **ملف المسار:** `src/routes/admin.notifications.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** إشعارات الإدارة وإرسال إشعارات للعملاء
- **الصلاحية:** `notifications.view` — عرض الإشعارات
- **الأدوار المسموح لها:** system_admin, admin, manager, warehouse, accountant
- **العمليات:** view, create, edit
- **مصدر البيانات:** Supabase + Realtime
- **الجداول:** notifications
- **APIs:** —
- **المكونات:** —
- **الظهور في القائمة الجانبية:** نعم (ترتيب 12)
- **شارة (Badge):** unreadNotifications
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 2
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** لا
- **حجم الملف:** 133 سطر

## سجل العمليات — `/admin/audit`

- **المعرّف:** `audit`
- **الوحدة:** التقارير والمراقبة (`reports`)
- **ملف المسار:** `src/routes/admin.audit.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** سجل تدقيق كامل للتغييرات الحساسة
- **الصلاحية:** `audit.view` — عرض سجل العمليات
- **الأدوار المسموح لها:** system_admin, admin
- **العمليات:** view, export
- **مصدر البيانات:** Supabase
- **الجداول:** audit_logs
- **APIs:** —
- **المكونات:** lib/audit.ts
- **الظهور في القائمة الجانبية:** نعم (ترتيب 13)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 0
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** لا
- **حجم الملف:** 101 سطر

## سجل الأخطاء — `/admin/errors`

- **المعرّف:** `errors`
- **الوحدة:** التقارير والمراقبة (`reports`)
- **ملف المسار:** `src/routes/admin.errors.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** مراقبة أخطاء الواجهة والخادم ومعالجتها
- **الصلاحية:** `errors.view` — عرض سجل الأخطاء
- **الأدوار المسموح لها:** system_admin, admin
- **العمليات:** view, edit, delete
- **مصدر البيانات:** Supabase
- **الجداول:** error_logs
- **APIs:** —
- **المكونات:** lib/error-logger.ts, lib/error-capture.ts
- **الظهور في القائمة الجانبية:** نعم (ترتيب 14)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 3
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** لا
- **حجم الملف:** 135 سطر

## صحة النظام — `/admin/health`

- **المعرّف:** `health`
- **الوحدة:** التقارير والمراقبة (`reports`)
- **ملف المسار:** `src/routes/admin.health.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** فحوصات سلامة البيانات والبنية
- **الصلاحية:** `health.view` — عرض صحة النظام
- **الأدوار المسموح لها:** system_admin, admin, manager, warehouse, accountant
- **العمليات:** view, run
- **مصدر البيانات:** Supabase RPC
- **الجداول:** —
- **APIs:** rpc:system_health_check, rpc:heal_missing_profiles
- **المكونات:** —
- **الظهور في القائمة الجانبية:** نعم (ترتيب 15)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 1
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** لا
- **حجم الملف:** 186 سطر

## الإعدادات — `/admin/settings`

- **المعرّف:** `settings`
- **الوحدة:** الإعدادات والمظهر (`settings`)
- **ملف المسار:** `src/routes/admin.settings.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** إعدادات المتجر والعملة والواتساب والملكية والاشتراك
- **الصلاحية:** `settings.manage` — إدارة الإعدادات
- **الأدوار المسموح لها:** system_admin, admin
- **العمليات:** view, edit, export
- **مصدر البيانات:** Supabase
- **الجداول:** admin_settings, ownership_changes
- **APIs:** —
- **المكونات:** —
- **الظهور في القائمة الجانبية:** نعم (ترتيب 17)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 14
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** نعم
- **حجم الملف:** 655 سطر

## إعدادات مظهر التطبيق — `/admin/appearance`

- **المعرّف:** `appearance`
- **الوحدة:** الإعدادات والمظهر (`settings`)
- **ملف المسار:** `src/routes/admin.appearance.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** قوالب الألوان والهوية البصرية
- **الصلاحية:** `appearance.manage` — إدارة مظهر التطبيق
- **الأدوار المسموح لها:** system_admin, admin
- **العمليات:** view, edit
- **مصدر البيانات:** Supabase
- **الجداول:** admin_settings
- **APIs:** —
- **المكونات:** lib/theme.ts
- **الظهور في القائمة الجانبية:** نعم (ترتيب 18)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 4
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** لا
- **حجم الملف:** 157 سطر

## معمارية النظام — `/admin/architecture`

- **المعرّف:** `architecture`
- **الوحدة:** الإعدادات والمظهر (`settings`)
- **ملف المسار:** `src/routes/admin.architecture.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** توثيق تلقائي لهيكل النظام: الوحدات، الصفحات، الصلاحيات، الأدوار، الجداول والتكاملات
- **الصلاحية:** `settings.manage` — إدارة الإعدادات
- **الأدوار المسموح لها:** system_admin, admin
- **العمليات:** view, export
- **مصدر البيانات:** سجل النظام داخل الكود
- **الجداول:** —
- **APIs:** —
- **المكونات:** lib/registry/*, admin.architecture.tsx
- **الظهور في القائمة الجانبية:** نعم (ترتيب 22)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 4
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** لا
- **فلاتر:** لا
- **حجم الملف:** 79 سطر

## المستخدمون والصلاحيات — `/admin/users`

- **المعرّف:** `users`
- **الوحدة:** المستخدمون والصلاحيات (`users`)
- **ملف المسار:** `src/routes/admin.users.tsx`
- **التخطيط (Layout):** `src/routes/admin.tsx` (AdminLayout) داخل `__root`
- **الوصف:** إدارة أدوار الفريق والصلاحيات
- **الصلاحية:** `users.manage` — إدارة المستخدمين والصلاحيات
- **الأدوار المسموح لها:** system_admin, admin, customer_manager
- **العمليات:** view, create, edit, delete
- **مصدر البيانات:** Supabase
- **الجداول:** profiles, user_roles
- **APIs:** rpc:has_role, rpc:is_admin_any
- **المكونات:** —
- **الظهور في القائمة الجانبية:** نعم (ترتيب 10)
- **شارة (Badge):** —
- **حالة التحميل:** —
- **حالة الخطأ:** —
- **الحالة الفارغة:** —

- **الأزرار (عدد عناصر الأزرار في الملف):** 6
- **النوافذ/الحوارات:** 0
- **بحث داخل الصفحة:** نعم
- **فلاتر:** نعم
- **حجم الملف:** 232 سطر

