# 04 — الأدوار والصلاحيات

> المصدر: `src/lib/registry/permissions.ts` + سياسات RLS في قاعدة البيانات — 2026-08-01 23:33 UTC

## الأدوار (7)

| الدور | الاسم | الوصف | عدد الصلاحيات |
| --- | --- | --- | --- |
| `system_admin` | مدير النظام | صلاحيات كاملة بما فيها إدارة الأدوار الحساسة | 29 |
| `admin` | مدير | صلاحيات كاملة على لوحة التحكم | 29 |
| `manager` | مشرف | الأصناف والطلبات والتقارير | 13 |
| `warehouse` | مخزن | المخزون والأصناف والطلبات (عرض) | 9 |
| `accountant` | محاسب | الطلبات والتقارير والتصدير | 9 |
| `customer_manager` | مسؤول العملاء | العملاء والمستخدمون وأجهزة العملاء | 5 |
| `customer` | عميل | بوابة العميل فقط — لا وصول للوحة التحكم | 0 |

## الصلاحيات (29)

| الصلاحية | الوصف | الأدوار | الصفحات المرتبطة |
| --- | --- | --- | --- |
| `dashboard.view` | عرض الرئيسية | system_admin, admin, manager, warehouse, accountant, customer_manager | /admin |
| `products.view` | عرض الأصناف | system_admin, admin, manager, warehouse, accountant | /admin/catalog |
| `products.create` | إضافة صنف | system_admin, admin, manager | — |
| `products.edit` | تعديل صنف | system_admin, admin, manager | — |
| `products.delete` | حذف صنف | system_admin, admin, manager | — |
| `prices.edit` | تعديل الأسعار | system_admin, admin | — |
| `stock.edit` | تعديل المخزون | system_admin, admin, warehouse | — |
| `orders.view` | عرض الطلبات | system_admin, admin, manager, warehouse, accountant | /admin/orders, /admin/order/$id |
| `orders.manage` | إدارة الطلبات (اعتماد/رفض) | system_admin, admin, manager | — |
| `orders.export` | تصدير الطلبات | system_admin, admin, manager, accountant | — |
| `customers.view` | عرض العملاء | system_admin, admin, manager, warehouse, accountant, customer_manager | /admin/customers |
| `customers.manage` | إدارة العملاء | system_admin, admin, customer_manager | — |
| `devices.manage` | إدارة أجهزة العملاء | system_admin, admin, customer_manager | /admin/devices |
| `users.manage` | إدارة المستخدمين والصلاحيات | system_admin, admin, customer_manager | /admin/users |
| `invites.manage` | إدارة روابط الدعوة | system_admin, admin | /admin/invites |
| `reports.view` | عرض التقارير | system_admin, admin, manager, warehouse, accountant | /admin/reports |
| `notifications.view` | عرض الإشعارات | system_admin, admin, manager, warehouse, accountant | /admin/notifications |
| `audit.view` | عرض سجل العمليات | system_admin, admin | /admin/audit |
| `errors.view` | عرض سجل الأخطاء | system_admin, admin | /admin/errors |
| `health.view` | عرض صحة النظام | system_admin, admin, manager, warehouse, accountant | /admin/health |
| `import.run` | تشغيل الاستيراد | system_admin, admin | /admin/import |
| `import.logs.view` | عرض سجل الاستيراد | system_admin, admin | /admin/import-logs |
| `images.optimize` | تحسين الصور | system_admin, admin, manager, warehouse, accountant | /admin/images |
| `settings.manage` | إدارة الإعدادات | system_admin, admin | /admin/settings, /admin/architecture |
| `appearance.manage` | إدارة مظهر التطبيق | system_admin, admin | /admin/appearance |
| `ai.view` | عرض لوحة الذكاء الاصطناعي | system_admin, admin | /admin/ai |
| `ai.sync` | مزامنة بيانات الذكاء الاصطناعي | system_admin, admin | — |
| `devai.view` | منصة مساعد المطور | system_admin, admin | /admin/dev-ai |
| `onyx.manage` | إدارة ربط Onyx | system_admin, admin | /admin/onyx |

## مصفوفة الصلاحيات (Permission Matrix)

| الصلاحية | system_admin | admin | manager | warehouse | accountant | customer_manager | customer |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `dashboard.view` | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ |
| `products.view` | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ | ✘ |
| `products.create` | ✔ | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ |
| `products.edit` | ✔ | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ |
| `products.delete` | ✔ | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ |
| `prices.edit` | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ | ✘ |
| `stock.edit` | ✔ | ✔ | ✘ | ✔ | ✘ | ✘ | ✘ |
| `orders.view` | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ | ✘ |
| `orders.manage` | ✔ | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ |
| `orders.export` | ✔ | ✔ | ✔ | ✘ | ✔ | ✘ | ✘ |
| `customers.view` | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ |
| `customers.manage` | ✔ | ✔ | ✘ | ✘ | ✘ | ✔ | ✘ |
| `devices.manage` | ✔ | ✔ | ✘ | ✘ | ✘ | ✔ | ✘ |
| `users.manage` | ✔ | ✔ | ✘ | ✘ | ✘ | ✔ | ✘ |
| `invites.manage` | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ | ✘ |
| `reports.view` | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ | ✘ |
| `notifications.view` | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ | ✘ |
| `audit.view` | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ | ✘ |
| `errors.view` | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ | ✘ |
| `health.view` | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ | ✘ |
| `import.run` | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ | ✘ |
| `import.logs.view` | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ | ✘ |
| `images.optimize` | ✔ | ✔ | ✔ | ✔ | ✔ | ✘ | ✘ |
| `settings.manage` | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ | ✘ |
| `appearance.manage` | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ | ✘ |
| `ai.view` | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ | ✘ |
| `ai.sync` | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ | ✘ |
| `devai.view` | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ | ✘ |
| `onyx.manage` | ✔ | ✔ | ✘ | ✘ | ✘ | ✘ | ✘ |

## مصفوفة الأدوار (Role Matrix — العمليات المسموحة والممنوعة)

### مدير النظام (`system_admin`)

- **مسموح (29):** `dashboard.view`, `products.view`, `products.create`, `products.edit`, `products.delete`, `prices.edit`, `stock.edit`, `orders.view`, `orders.manage`, `orders.export`, `customers.view`, `customers.manage`, `devices.manage`, `users.manage`, `invites.manage`, `reports.view`, `notifications.view`, `audit.view`, `errors.view`, `health.view`, `import.run`, `import.logs.view`, `images.optimize`, `settings.manage`, `appearance.manage`, `ai.view`, `ai.sync`, `devai.view`, `onyx.manage`
- **ممنوع (0):** —
- **الصفحات المتاحة:** /admin, /admin/catalog, /admin/import, /admin/import-logs, /admin/images, /admin/orders, /admin/order/$id, /admin/customers, /admin/devices, /admin/users, /admin/reports, /admin/notifications, /admin/audit, /admin/errors, /admin/health, /admin/invites, /admin/settings, /admin/appearance, /admin/ai, /admin/dev-ai, /admin/onyx, /admin/architecture

### مدير (`admin`)

- **مسموح (29):** `dashboard.view`, `products.view`, `products.create`, `products.edit`, `products.delete`, `prices.edit`, `stock.edit`, `orders.view`, `orders.manage`, `orders.export`, `customers.view`, `customers.manage`, `devices.manage`, `users.manage`, `invites.manage`, `reports.view`, `notifications.view`, `audit.view`, `errors.view`, `health.view`, `import.run`, `import.logs.view`, `images.optimize`, `settings.manage`, `appearance.manage`, `ai.view`, `ai.sync`, `devai.view`, `onyx.manage`
- **ممنوع (0):** —
- **الصفحات المتاحة:** /admin, /admin/catalog, /admin/import, /admin/import-logs, /admin/images, /admin/orders, /admin/order/$id, /admin/customers, /admin/devices, /admin/users, /admin/reports, /admin/notifications, /admin/audit, /admin/errors, /admin/health, /admin/invites, /admin/settings, /admin/appearance, /admin/ai, /admin/dev-ai, /admin/onyx, /admin/architecture

### مشرف (`manager`)

- **مسموح (13):** `dashboard.view`, `products.view`, `products.create`, `products.edit`, `products.delete`, `orders.view`, `orders.manage`, `orders.export`, `customers.view`, `reports.view`, `notifications.view`, `health.view`, `images.optimize`
- **ممنوع (16):** `prices.edit`, `stock.edit`, `customers.manage`, `devices.manage`, `users.manage`, `invites.manage`, `audit.view`, `errors.view`, `import.run`, `import.logs.view`, `settings.manage`, `appearance.manage`, `ai.view`, `ai.sync`, `devai.view`, `onyx.manage`
- **الصفحات المتاحة:** /admin, /admin/catalog, /admin/images, /admin/orders, /admin/order/$id, /admin/customers, /admin/reports, /admin/notifications, /admin/health

### مخزن (`warehouse`)

- **مسموح (9):** `dashboard.view`, `products.view`, `stock.edit`, `orders.view`, `customers.view`, `reports.view`, `notifications.view`, `health.view`, `images.optimize`
- **ممنوع (20):** `products.create`, `products.edit`, `products.delete`, `prices.edit`, `orders.manage`, `orders.export`, `customers.manage`, `devices.manage`, `users.manage`, `invites.manage`, `audit.view`, `errors.view`, `import.run`, `import.logs.view`, `settings.manage`, `appearance.manage`, `ai.view`, `ai.sync`, `devai.view`, `onyx.manage`
- **الصفحات المتاحة:** /admin, /admin/catalog, /admin/images, /admin/orders, /admin/order/$id, /admin/customers, /admin/reports, /admin/notifications, /admin/health

### محاسب (`accountant`)

- **مسموح (9):** `dashboard.view`, `products.view`, `orders.view`, `orders.export`, `customers.view`, `reports.view`, `notifications.view`, `health.view`, `images.optimize`
- **ممنوع (20):** `products.create`, `products.edit`, `products.delete`, `prices.edit`, `stock.edit`, `orders.manage`, `customers.manage`, `devices.manage`, `users.manage`, `invites.manage`, `audit.view`, `errors.view`, `import.run`, `import.logs.view`, `settings.manage`, `appearance.manage`, `ai.view`, `ai.sync`, `devai.view`, `onyx.manage`
- **الصفحات المتاحة:** /admin, /admin/catalog, /admin/images, /admin/orders, /admin/order/$id, /admin/customers, /admin/reports, /admin/notifications, /admin/health

### مسؤول العملاء (`customer_manager`)

- **مسموح (5):** `dashboard.view`, `customers.view`, `customers.manage`, `devices.manage`, `users.manage`
- **ممنوع (24):** `products.view`, `products.create`, `products.edit`, `products.delete`, `prices.edit`, `stock.edit`, `orders.view`, `orders.manage`, `orders.export`, `invites.manage`, `reports.view`, `notifications.view`, `audit.view`, `errors.view`, `health.view`, `import.run`, `import.logs.view`, `images.optimize`, `settings.manage`, `appearance.manage`, `ai.view`, `ai.sync`, `devai.view`, `onyx.manage`
- **الصفحات المتاحة:** /admin, /admin/customers, /admin/devices, /admin/users

### عميل (`customer`)

- **مسموح (0):** —
- **ممنوع (29):** `dashboard.view`, `products.view`, `products.create`, `products.edit`, `products.delete`, `prices.edit`, `stock.edit`, `orders.view`, `orders.manage`, `orders.export`, `customers.view`, `customers.manage`, `devices.manage`, `users.manage`, `invites.manage`, `reports.view`, `notifications.view`, `audit.view`, `errors.view`, `health.view`, `import.run`, `import.logs.view`, `images.optimize`, `settings.manage`, `appearance.manage`, `ai.view`, `ai.sync`, `devai.view`, `onyx.manage`
- **الصفحات المتاحة:** —

## سياسات RLS (84)

| الجدول | السياسة | العملية | الأدوار | USING | WITH CHECK |
| --- | --- | --- | --- | --- | --- |
| `admin_settings` | auth read settings | SELECT | {authenticated} | `true` | `—` |
| `admin_settings` | settings admin write | ALL | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
| `ai_alerts` | ai_alerts_admin_all | ALL | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
| `ai_assistant_messages` | ai_assistant_admin_all | ALL | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
| `ai_cashiers_snapshot` | admins manage cashiers snapshot | ALL | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
| `ai_customer_receivables_snapshot` | ai_receivables_admin_all | ALL | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
| `ai_customers_snapshot` | ai_customers_admin_all | ALL | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
| `ai_products_snapshot` | ai_products_admin_all | ALL | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
| `ai_purchases_snapshot` | ai_purch_admin_all | ALL | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
| `ai_sales_snapshot` | ai_sales_admin_all | ALL | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
| `ai_stock_movements_snapshot` | ai_moves_admin_all | ALL | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
| `ai_stock_snapshot` | ai_stock_admin_all | ALL | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
| `ai_supplier_obligations_snapshot` | admins manage supplier obligations | ALL | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
| `ai_sync_batches` | ai_batches_admin_all | ALL | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
| `ai_sync_batches` | ai_batches_uploader_select | SELECT | {authenticated} | `(uploaded_by = auth.uid())` | `—` |
| `ai_tasks` | ai_tasks_admin_all | ALL | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
| `audit_logs` | audit insert own | INSERT | {authenticated} | `—` | `(auth.uid() = actor_id)` |
| `audit_logs` | audit read admin | SELECT | {authenticated} | `is_admin_any(auth.uid())` | `—` |
| `categories` | auth read categories | SELECT | {authenticated} | `true` | `—` |
| `categories` | catalog manage categories | ALL | {authenticated} | `can_manage_catalog(auth.uid())` | `can_manage_catalog(auth.uid())` |
| `dev_ai_audit` | dev_ai_audit_admin_insert | INSERT | {authenticated} | `—` | `has_role(auth.uid(), 'admin'::app_role)` |
| `dev_ai_audit` | dev_ai_audit_admin_read | SELECT | {authenticated} | `has_role(auth.uid(), 'admin'::app_role)` | `—` |
| `dev_ai_conversations` | dev_ai_conv_admin_all | ALL | {authenticated} | `has_role(auth.uid(), 'admin'::app_role)` | `has_role(auth.uid(), 'admin'::app_role)` |
| `dev_ai_messages` | dev_ai_msg_admin_all | ALL | {authenticated} | `has_role(auth.uid(), 'admin'::app_role)` | `has_role(auth.uid(), 'admin'::app_role)` |
| `dev_ai_patches` | dev_ai_patches_admin_all | ALL | {authenticated} | `has_role(auth.uid(), 'admin'::app_role)` | `has_role(auth.uid(), 'admin'::app_role)` |
| `dev_ai_settings` | dev_ai_settings_admin_all | ALL | {authenticated} | `has_role(auth.uid(), 'admin'::app_role)` | `has_role(auth.uid(), 'admin'::app_role)` |
| `device_change_requests` | own requests read | SELECT | {authenticated} | `(user_id = auth.uid())` | `—` |
| `device_change_requests` | staff read requests | SELECT | {authenticated} | `is_staff(auth.uid())` | `—` |
| `error_logs` | admins_can_update_errors | UPDATE | {authenticated} | `(has_role(auth.uid(), 'admin'::app_role) OR is_system_admin(auth.uid()))` | `—` |
| `error_logs` | authenticated_can_report_errors | INSERT | {authenticated} | `—` | `true` |
| `error_logs` | staff_can_read_errors | SELECT | {authenticated} | `is_staff(auth.uid())` | `—` |
| `error_logs` | system_admin_can_delete_errors | DELETE | {authenticated} | `is_system_admin(auth.uid())` | `—` |
| `import_job_rows` | admins_insert_import_job_rows | INSERT | {authenticated} | `—` | `(is_admin_any(auth.uid()) OR is_staff(auth.uid()))` |
| `import_job_rows` | admins_read_import_job_rows | SELECT | {authenticated} | `(is_admin_any(auth.uid()) OR is_staff(auth.uid()))` | `—` |
| `import_jobs` | admins_read_import_jobs | SELECT | {authenticated} | `(is_admin_any(auth.uid()) OR is_staff(auth.uid()))` | `—` |
| `import_jobs` | admins_update_import_jobs | UPDATE | {authenticated} | `(is_admin_any(auth.uid()) OR is_staff(auth.uid()))` | `(is_admin_any(auth.uid()) OR is_staff(auth.uid()))` |
| `import_jobs` | admins_write_import_jobs | INSERT | {authenticated} | `—` | `(is_admin_any(auth.uid()) OR is_staff(auth.uid()))` |
| `import_locks` | admins_manage_import_locks | ALL | {authenticated} | `(is_admin_any(auth.uid()) OR is_staff(auth.uid()))` | `(is_admin_any(auth.uid()) OR is_staff(auth.uid()))` |
| `import_snapshots` | admins_read_import_snapshots | SELECT | {authenticated} | `is_admin_any(auth.uid())` | `—` |
| `import_snapshots` | admins_write_import_snapshots | INSERT | {authenticated} | `—` | `is_admin_any(auth.uid())` |
| `login_history` | insert own login | INSERT | {authenticated} | `—` | `(auth.uid() = user_id)` |
| `login_history` | own login history | SELECT | {authenticated} | `((auth.uid() = user_id) OR has_role(auth.uid(), 'admin'::app_role))` | `—` |
| `notifications` | notif admin delete | DELETE | {authenticated} | `is_admin_any(auth.uid())` | `—` |
| `notifications` | notif read own or staff | SELECT | {authenticated} | `(is_staff(auth.uid()) OR ((audience = 'user'::text) AND (user_id = auth.uid())) OR (audience = 'broadcast'::text) OR ((audience = 'tier'::text) AND (tier = current_user_tier())))` | `—` |
| `notifications` | notif staff insert | INSERT | {authenticated} | `—` | `is_staff(auth.uid())` |
| `notifications` | notif update own or staff | UPDATE | {authenticated} | `(((audience = 'user'::text) AND (user_id = auth.uid())) OR is_staff(auth.uid()))` | `—` |
| `offer_items` | offer_items manage | ALL | {authenticated} | `can_manage_catalog(auth.uid())` | `can_manage_catalog(auth.uid())` |
| `offer_items` | offer_items read | SELECT | {authenticated} | `true` | `—` |
| `onyx_config` | Admins manage onyx_config | ALL | {authenticated} | `has_role(auth.uid(), 'admin'::app_role)` | `has_role(auth.uid(), 'admin'::app_role)` |
| `onyx_sync_log` | Admins view onyx_sync_log | SELECT | {authenticated} | `has_role(auth.uid(), 'admin'::app_role)` | `—` |
| `order_items` | insert own order items | INSERT | {authenticated} | `—` | `(EXISTS ( SELECT 1    FROM orders o   WHERE ((o.id = order_items.order_id) AND (o.user_id = auth.uid()))))` |
| `order_items` | order_items read own or staff | SELECT | {authenticated} | `(EXISTS ( SELECT 1    FROM orders o   WHERE ((o.id = order_items.order_id) AND ((o.user_id = auth.uid()) OR is_staff(auth.uid())))))` | `—` |
| `order_items` | order_items staff manage | ALL | {authenticated} | `can_manage_orders(auth.uid())` | `can_manage_orders(auth.uid())` |
| `order_status_history` | timeline insert staff or owner | INSERT | {authenticated} | `—` | `(can_manage_orders(auth.uid()) OR (EXISTS ( SELECT 1    FROM orders o   WHERE ((o.id = order_status_history.order_id) AND (o.user_id = auth.uid())))))` |
| `order_status_history` | timeline read own or staff | SELECT | {authenticated} | `(EXISTS ( SELECT 1    FROM orders o   WHERE ((o.id = order_status_history.order_id) AND ((o.user_id = auth.uid()) OR is_staff(auth.uid())))))` | `—` |
| `orders` | orders admin delete | DELETE | {authenticated} | `is_admin_any(auth.uid())` | `—` |
| `orders` | orders read own or staff | SELECT | {authenticated} | `((auth.uid() = user_id) OR is_staff(auth.uid()))` | `—` |
| `orders` | orders staff update | UPDATE | {authenticated} | `can_manage_orders(auth.uid())` | `can_manage_orders(auth.uid())` |
| `orders` | own orders insert | INSERT | {authenticated} | `—` | `(auth.uid() = user_id)` |
| `orders` | own orders rate | UPDATE | {authenticated} | `(user_id = auth.uid())` | `(user_id = auth.uid())` |
| `ownership_changes` | admins read ownership changes | SELECT | {authenticated} | `(has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'system_admin'::app_role))` | `—` |
| `ownership_changes` | admins write ownership changes | ALL | {authenticated} | `(has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'system_admin'::app_role))` | `(has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'system_admin'::app_role))` |
| `password_reset_requests` | anyone can request reset | INSERT | {anon,authenticated} | `—` | `((phone ~ '^[0-9+]{7,20}$'::text) AND (( SELECT count(*) AS count    FROM password_reset_requests r   WHERE ((r.phone = password_reset_requests.phone) AND (r.created_at > (now() - ` |
| `password_reset_requests` | resets admin update | UPDATE | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
| `password_reset_requests` | resets staff read | SELECT | {authenticated} | `is_staff(auth.uid())` | `—` |
| `product_prices` | prices manage | ALL | {authenticated} | `can_edit_prices(auth.uid())` | `can_edit_prices(auth.uid())` |
| `product_prices` | user reads own tier price | SELECT | {authenticated} | `((tier = current_user_tier()) OR has_role(auth.uid(), 'admin'::app_role))` | `—` |
| `products` | auth read products | SELECT | {authenticated} | `true` | `—` |
| `products` | catalog delete products | DELETE | {authenticated} | `is_admin_any(auth.uid())` | `—` |
| `products` | catalog manage products | INSERT | {authenticated} | `—` | `can_manage_catalog(auth.uid())` |
| `products` | catalog update products | UPDATE | {authenticated} | `(can_manage_catalog(auth.uid()) OR can_edit_stock(auth.uid()))` | `(can_manage_catalog(auth.uid()) OR can_edit_stock(auth.uid()))` |
| `profiles` | own profile insert | INSERT | {authenticated} | `—` | `(auth.uid() = id)` |
| `profiles` | profiles delete blocked | DELETE | {authenticated} | `false` | `—` |
| `profiles` | profiles read own or staff | SELECT | {authenticated} | `((auth.uid() = id) OR is_staff(auth.uid()))` | `—` |
| `profiles` | profiles update by manager | UPDATE | {authenticated} | `(is_admin_any(auth.uid()) OR can_manage_customers(auth.uid()))` | `(is_admin_any(auth.uid()) OR can_manage_customers(auth.uid()))` |
| `profiles` | profiles update self | UPDATE | {authenticated} | `(auth.uid() = id)` | `(auth.uid() = id)` |
| `stock_sync_snapshots` | admins_read_stock_sync_snapshots | SELECT | {authenticated} | `is_admin_any(auth.uid())` | `—` |
| `stock_sync_snapshots` | admins_update_stock_sync_snapshots | UPDATE | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
| `stock_sync_snapshots` | admins_write_stock_sync_snapshots | INSERT | {authenticated} | `—` | `is_admin_any(auth.uid())` |
| `user_devices` | admin delete devices | DELETE | {authenticated} | `is_admin_any(auth.uid())` | `—` |
| `user_devices` | own device read | SELECT | {authenticated} | `(user_id = auth.uid())` | `—` |
| `user_devices` | staff read devices | SELECT | {authenticated} | `is_staff(auth.uid())` | `—` |
| `user_roles` | read own roles | SELECT | {authenticated} | `((auth.uid() = user_id) OR has_role(auth.uid(), 'admin'::app_role))` | `—` |
| `user_roles` | user_roles admin manage | ALL | {authenticated} | `is_admin_any(auth.uid())` | `is_admin_any(auth.uid())` |
