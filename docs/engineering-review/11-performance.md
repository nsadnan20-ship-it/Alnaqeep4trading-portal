# 11 — الأداء

> 2026-08-01 23:33 UTC

## التخزين المؤقت (Cache)

- TanStack Query مستخدم في 43 ملف (useQuery/useMutation + مفاتيح استعلام).
- Service Worker (`public/sw.js`) يقوم بـ precache لأصول التطبيق الأساسية عبر `src/lib/pwa.ts`.
- تخزين محلي: السلة، إعدادات التنبيهات، طابور الطلبات (`order-outbox`).

## التحميل الكسول (Lazy Loading)

- عدد مواضع `import(` الديناميكي في الكود: 14.
- عدد مواضع `loading="lazy"` على الصور: 4.
- تقسيم الكود تلقائي على مستوى المسارات عبر TanStack Router.
- التصنيفات الفرعية والمنتجات تُجلب عند الطلب (Accordion + جلب كسول) في متجر العميل.

## تحسين الاستعلامات

- استخدام `select` محدد الأعمدة و`range/limit` في صفحات القوائم.
- دوال قاعدة بيانات مجمّعة (RPC) لتقليل الرحلات: `ai_low_stock`, `ai_upcoming_obligations`, `ai_inventory_turnover`, `ai_cashiers_summary`, `has_role`, `current_user_tier`, `ai_customer_receivables_aging`, `ai_liquidity_kpis`, `import_release_lock`, `import_acquire_lock`, `import_job_finalize`, `can_import`, `search_products`, `apply_ai_stock_sync`, `preview_ai_stock_sync`, `create_order`, `register_device`, `unbind_user_device`, `can_edit_prices`, `can_edit_stock` …
- عمليات الاستيراد تتم على دفعات (chunks) عبر `import_upsert_chunk`.

## تحسين الصور

- `src/lib/image-optimize.ts`: تحويل إلى WebP/AVIF، تصغير الأبعاد، إزالة البيانات الوصفية.
- `src/components/SmartImage.tsx`: عرض متدرج/بديل عند فشل التحميل.
- صفحة `/admin/images` لتحسين الصور القديمة دفعة واحدة.

## الفهارس (145)

| الجدول | الفهرس | التعريف |
| --- | --- | --- |
| `admin_settings` | `admin_settings_pkey` | `CREATE UNIQUE INDEX admin_settings_pkey ON public.admin_settings USING btree (id)` |
| `ai_alerts` | `ai_alerts_created_idx` | `CREATE INDEX ai_alerts_created_idx ON public.ai_alerts USING btree (created_at DESC)` |
| `ai_alerts` | `ai_alerts_pkey` | `CREATE UNIQUE INDEX ai_alerts_pkey ON public.ai_alerts USING btree (id)` |
| `ai_alerts` | `idx_ai_alerts_open` | `CREATE INDEX idx_ai_alerts_open ON public.ai_alerts USING btree (created_at DESC) WHERE (resolved_at IS NULL)` |
| `ai_assistant_messages` | `ai_assistant_messages_pkey` | `CREATE UNIQUE INDEX ai_assistant_messages_pkey ON public.ai_assistant_messages USING btree (id)` |
| `ai_assistant_messages` | `ai_assistant_user_idx` | `CREATE INDEX ai_assistant_user_idx ON public.ai_assistant_messages USING btree (user_id, created_at DESC)` |
| `ai_cashiers_snapshot` | `ai_cashiers_snapshot_key` | `CREATE UNIQUE INDEX ai_cashiers_snapshot_key ON public.ai_cashiers_snapshot USING btree (cashier_code, movement_date, reference)` |
| `ai_cashiers_snapshot` | `ai_cashiers_snapshot_pkey` | `CREATE UNIQUE INDEX ai_cashiers_snapshot_pkey ON public.ai_cashiers_snapshot USING btree (id)` |
| `ai_cashiers_snapshot` | `idx_ai_cashiers_code` | `CREATE INDEX idx_ai_cashiers_code ON public.ai_cashiers_snapshot USING btree (cashier_code)` |
| `ai_cashiers_snapshot` | `idx_ai_cashiers_date` | `CREATE INDEX idx_ai_cashiers_date ON public.ai_cashiers_snapshot USING btree (movement_date DESC)` |
| `ai_customer_receivables_snapshot` | `ai_customer_receivables_snapshot_key` | `CREATE UNIQUE INDEX ai_customer_receivables_snapshot_key ON public.ai_customer_receivables_snapshot USING btree (customer_code, invoice_ref)` |
| `ai_customer_receivables_snapshot` | `ai_customer_receivables_snapshot_pkey` | `CREATE UNIQUE INDEX ai_customer_receivables_snapshot_pkey ON public.ai_customer_receivables_snapshot USING btree (id)` |
| `ai_customer_receivables_snapshot` | `ai_receivables_customer_idx` | `CREATE INDEX ai_receivables_customer_idx ON public.ai_customer_receivables_snapshot USING btree (customer_code)` |
| `ai_customer_receivables_snapshot` | `ai_receivables_due_idx` | `CREATE INDEX ai_receivables_due_idx ON public.ai_customer_receivables_snapshot USING btree (due_date)` |
| `ai_customer_receivables_snapshot` | `idx_ai_recv_due` | `CREATE INDEX idx_ai_recv_due ON public.ai_customer_receivables_snapshot USING btree (due_date)` |
| `ai_customers_snapshot` | `ai_customers_code_idx` | `CREATE INDEX ai_customers_code_idx ON public.ai_customers_snapshot USING btree (code)` |
| `ai_customers_snapshot` | `ai_customers_snapshot_code_key` | `CREATE UNIQUE INDEX ai_customers_snapshot_code_key ON public.ai_customers_snapshot USING btree (code)` |
| `ai_customers_snapshot` | `ai_customers_snapshot_pkey` | `CREATE UNIQUE INDEX ai_customers_snapshot_pkey ON public.ai_customers_snapshot USING btree (id)` |
| `ai_products_snapshot` | `ai_products_batch_idx` | `CREATE INDEX ai_products_batch_idx ON public.ai_products_snapshot USING btree (batch_id)` |
| `ai_products_snapshot` | `ai_products_sku_idx` | `CREATE INDEX ai_products_sku_idx ON public.ai_products_snapshot USING btree (sku)` |
| `ai_products_snapshot` | `ai_products_snapshot_pkey` | `CREATE UNIQUE INDEX ai_products_snapshot_pkey ON public.ai_products_snapshot USING btree (id)` |
| `ai_products_snapshot` | `ai_products_snapshot_sku_key` | `CREATE UNIQUE INDEX ai_products_snapshot_sku_key ON public.ai_products_snapshot USING btree (sku)` |
| `ai_products_snapshot` | `idx_ai_products_sku` | `CREATE INDEX idx_ai_products_sku ON public.ai_products_snapshot USING btree (sku)` |
| `ai_purchases_snapshot` | `ai_purch_batch_idx` | `CREATE INDEX ai_purch_batch_idx ON public.ai_purchases_snapshot USING btree (batch_id)` |
| `ai_purchases_snapshot` | `ai_purch_sku_date_idx` | `CREATE INDEX ai_purch_sku_date_idx ON public.ai_purchases_snapshot USING btree (sku, purchase_date)` |
| `ai_purchases_snapshot` | `ai_purchases_snapshot_key` | `CREATE UNIQUE INDEX ai_purchases_snapshot_key ON public.ai_purchases_snapshot USING btree (sku, purchase_date, supplier_code)` |
| `ai_purchases_snapshot` | `ai_purchases_snapshot_pkey` | `CREATE UNIQUE INDEX ai_purchases_snapshot_pkey ON public.ai_purchases_snapshot USING btree (id)` |
| `ai_purchases_snapshot` | `idx_ai_purchases_sku_date` | `CREATE INDEX idx_ai_purchases_sku_date ON public.ai_purchases_snapshot USING btree (sku, purchase_date DESC)` |
| `ai_sales_snapshot` | `ai_sales_batch_idx` | `CREATE INDEX ai_sales_batch_idx ON public.ai_sales_snapshot USING btree (batch_id)` |
| `ai_sales_snapshot` | `ai_sales_date_idx` | `CREATE INDEX ai_sales_date_idx ON public.ai_sales_snapshot USING btree (sale_date)` |
| `ai_sales_snapshot` | `ai_sales_sku_date_idx` | `CREATE INDEX ai_sales_sku_date_idx ON public.ai_sales_snapshot USING btree (sku, sale_date)` |
| `ai_sales_snapshot` | `ai_sales_snapshot_key` | `CREATE UNIQUE INDEX ai_sales_snapshot_key ON public.ai_sales_snapshot USING btree (sku, sale_date, customer_code)` |
| `ai_sales_snapshot` | `ai_sales_snapshot_pkey` | `CREATE UNIQUE INDEX ai_sales_snapshot_pkey ON public.ai_sales_snapshot USING btree (id)` |
| `ai_sales_snapshot` | `idx_ai_sales_sku_date` | `CREATE INDEX idx_ai_sales_sku_date ON public.ai_sales_snapshot USING btree (sku, sale_date DESC)` |
| `ai_stock_movements_snapshot` | `ai_moves_batch_idx` | `CREATE INDEX ai_moves_batch_idx ON public.ai_stock_movements_snapshot USING btree (batch_id)` |
| `ai_stock_movements_snapshot` | `ai_moves_sku_date_idx` | `CREATE INDEX ai_moves_sku_date_idx ON public.ai_stock_movements_snapshot USING btree (sku, movement_date)` |
| `ai_stock_movements_snapshot` | `ai_stock_movements_snapshot_key` | `CREATE UNIQUE INDEX ai_stock_movements_snapshot_key ON public.ai_stock_movements_snapshot USING btree (sku, movement_date, movement_type, reference)` |
| `ai_stock_movements_snapshot` | `ai_stock_movements_snapshot_pkey` | `CREATE UNIQUE INDEX ai_stock_movements_snapshot_pkey ON public.ai_stock_movements_snapshot USING btree (id)` |
| `ai_stock_movements_snapshot` | `idx_ai_movements_sku_date` | `CREATE INDEX idx_ai_movements_sku_date ON public.ai_stock_movements_snapshot USING btree (sku, movement_date DESC)` |
| `ai_stock_snapshot` | `ai_stock_batch_idx` | `CREATE INDEX ai_stock_batch_idx ON public.ai_stock_snapshot USING btree (batch_id)` |
| `ai_stock_snapshot` | `ai_stock_sku_idx` | `CREATE INDEX ai_stock_sku_idx ON public.ai_stock_snapshot USING btree (sku)` |
| `ai_stock_snapshot` | `ai_stock_snapshot_key` | `CREATE UNIQUE INDEX ai_stock_snapshot_key ON public.ai_stock_snapshot USING btree (sku, warehouse)` |
| `ai_stock_snapshot` | `ai_stock_snapshot_pkey` | `CREATE UNIQUE INDEX ai_stock_snapshot_pkey ON public.ai_stock_snapshot USING btree (id)` |
| `ai_stock_snapshot` | `idx_ai_stock_batch` | `CREATE INDEX idx_ai_stock_batch ON public.ai_stock_snapshot USING btree (batch_id)` |
| `ai_stock_snapshot` | `idx_ai_stock_sku` | `CREATE INDEX idx_ai_stock_sku ON public.ai_stock_snapshot USING btree (sku)` |
| `ai_supplier_obligations_snapshot` | `ai_supplier_obligations_snapshot_key` | `CREATE UNIQUE INDEX ai_supplier_obligations_snapshot_key ON public.ai_supplier_obligations_snapshot USING btree (supplier_code, invoice_ref)` |
| `ai_supplier_obligations_snapshot` | `ai_supplier_obligations_snapshot_pkey` | `CREATE UNIQUE INDEX ai_supplier_obligations_snapshot_pkey ON public.ai_supplier_obligations_snapshot USING btree (id)` |
| `ai_supplier_obligations_snapshot` | `idx_ai_oblig_due` | `CREATE INDEX idx_ai_oblig_due ON public.ai_supplier_obligations_snapshot USING btree (due_date)` |
| `ai_supplier_obligations_snapshot` | `idx_ai_supplier_obl_due` | `CREATE INDEX idx_ai_supplier_obl_due ON public.ai_supplier_obligations_snapshot USING btree (due_date)` |
| `ai_supplier_obligations_snapshot` | `idx_ai_supplier_obl_supplier` | `CREATE INDEX idx_ai_supplier_obl_supplier ON public.ai_supplier_obligations_snapshot USING btree (supplier_code)` |
| `ai_sync_batches` | `ai_sync_batches_pkey` | `CREATE UNIQUE INDEX ai_sync_batches_pkey ON public.ai_sync_batches USING btree (id)` |
| `ai_tasks` | `ai_tasks_pkey` | `CREATE UNIQUE INDEX ai_tasks_pkey ON public.ai_tasks USING btree (id)` |
| `ai_tasks` | `ai_tasks_status_idx` | `CREATE INDEX ai_tasks_status_idx ON public.ai_tasks USING btree (status)` |
| `ai_tasks` | `idx_ai_tasks_status` | `CREATE INDEX idx_ai_tasks_status ON public.ai_tasks USING btree (status, due_date)` |
| `audit_logs` | `audit_logs_created_at_idx` | `CREATE INDEX audit_logs_created_at_idx ON public.audit_logs USING btree (created_at DESC)` |
| `audit_logs` | `audit_logs_pkey` | `CREATE UNIQUE INDEX audit_logs_pkey ON public.audit_logs USING btree (id)` |
| `audit_logs` | `idx_audit_logs_actor` | `CREATE INDEX idx_audit_logs_actor ON public.audit_logs USING btree (actor_id)` |
| `audit_logs` | `idx_audit_logs_created` | `CREATE INDEX idx_audit_logs_created ON public.audit_logs USING btree (created_at DESC)` |
| `audit_logs` | `idx_audit_logs_created_at` | `CREATE INDEX idx_audit_logs_created_at ON public.audit_logs USING btree (created_at DESC)` |
| `audit_logs` | `idx_audit_logs_entity` | `CREATE INDEX idx_audit_logs_entity ON public.audit_logs USING btree (entity, entity_id)` |
| `categories` | `categories_name_key` | `CREATE UNIQUE INDEX categories_name_key ON public.categories USING btree (name)` |
| `categories` | `categories_pkey` | `CREATE UNIQUE INDEX categories_pkey ON public.categories USING btree (id)` |
| `categories` | `idx_categories_parent_id` | `CREATE INDEX idx_categories_parent_id ON public.categories USING btree (parent_id)` |
| `categories` | `idx_categories_parent_sort` | `CREATE INDEX idx_categories_parent_sort ON public.categories USING btree (parent_id, sort_order)` |
| `dev_ai_audit` | `dev_ai_audit_pkey` | `CREATE UNIQUE INDEX dev_ai_audit_pkey ON public.dev_ai_audit USING btree (id)` |
| `dev_ai_audit` | `idx_dev_ai_audit_created` | `CREATE INDEX idx_dev_ai_audit_created ON public.dev_ai_audit USING btree (created_at DESC)` |
| `dev_ai_conversations` | `dev_ai_conversations_pkey` | `CREATE UNIQUE INDEX dev_ai_conversations_pkey ON public.dev_ai_conversations USING btree (id)` |
| `dev_ai_messages` | `dev_ai_messages_pkey` | `CREATE UNIQUE INDEX dev_ai_messages_pkey ON public.dev_ai_messages USING btree (id)` |
| `dev_ai_messages` | `idx_dev_ai_messages_conv` | `CREATE INDEX idx_dev_ai_messages_conv ON public.dev_ai_messages USING btree (conversation_id, created_at)` |
| `dev_ai_patches` | `dev_ai_patches_pkey` | `CREATE UNIQUE INDEX dev_ai_patches_pkey ON public.dev_ai_patches USING btree (id)` |
| `dev_ai_patches` | `idx_dev_ai_patches_status` | `CREATE INDEX idx_dev_ai_patches_status ON public.dev_ai_patches USING btree (status, created_at DESC)` |
| `dev_ai_settings` | `dev_ai_settings_pkey` | `CREATE UNIQUE INDEX dev_ai_settings_pkey ON public.dev_ai_settings USING btree (id)` |
| `device_change_requests` | `device_change_requests_pending_uniq` | `CREATE UNIQUE INDEX device_change_requests_pending_uniq ON public.device_change_requests USING btree (user_id, device_id) WHERE (status = 'pending'::text)` |
| `device_change_requests` | `device_change_requests_pkey` | `CREATE UNIQUE INDEX device_change_requests_pkey ON public.device_change_requests USING btree (id)` |
| `device_change_requests` | `device_change_requests_status_idx` | `CREATE INDEX device_change_requests_status_idx ON public.device_change_requests USING btree (status, created_at DESC)` |
| `error_logs` | `error_logs_pkey` | `CREATE UNIQUE INDEX error_logs_pkey ON public.error_logs USING btree (id)` |
| `error_logs` | `idx_error_logs_created` | `CREATE INDEX idx_error_logs_created ON public.error_logs USING btree (created_at DESC) WHERE (resolved = false)` |
| `error_logs` | `idx_error_logs_created_at` | `CREATE INDEX idx_error_logs_created_at ON public.error_logs USING btree (created_at DESC)` |
| `error_logs` | `idx_error_logs_level` | `CREATE INDEX idx_error_logs_level ON public.error_logs USING btree (level)` |
| `error_logs` | `idx_error_logs_resolved` | `CREATE INDEX idx_error_logs_resolved ON public.error_logs USING btree (resolved, created_at DESC)` |
| `import_job_rows` | `idx_import_job_rows_job` | `CREATE INDEX idx_import_job_rows_job ON public.import_job_rows USING btree (job_id)` |
| `import_job_rows` | `import_job_rows_pkey` | `CREATE UNIQUE INDEX import_job_rows_pkey ON public.import_job_rows USING btree (id)` |
| `import_jobs` | `idx_import_jobs_created` | `CREATE INDEX idx_import_jobs_created ON public.import_jobs USING btree (created_at DESC)` |
| `import_jobs` | `idx_import_jobs_status` | `CREATE INDEX idx_import_jobs_status ON public.import_jobs USING btree (status)` |
| `import_jobs` | `idx_import_jobs_table` | `CREATE INDEX idx_import_jobs_table ON public.import_jobs USING btree (table_name)` |
| `import_jobs` | `idx_import_jobs_user` | `CREATE INDEX idx_import_jobs_user ON public.import_jobs USING btree (user_id)` |
| `import_jobs` | `import_jobs_pkey` | `CREATE UNIQUE INDEX import_jobs_pkey ON public.import_jobs USING btree (id)` |
| `import_locks` | `import_locks_pkey` | `CREATE UNIQUE INDEX import_locks_pkey ON public.import_locks USING btree (table_name)` |
| `import_snapshots` | `idx_import_snapshots_job` | `CREATE INDEX idx_import_snapshots_job ON public.import_snapshots USING btree (job_id)` |
| `import_snapshots` | `import_snapshots_pkey` | `CREATE UNIQUE INDEX import_snapshots_pkey ON public.import_snapshots USING btree (id)` |
| `login_history` | `idx_login_history_user` | `CREATE INDEX idx_login_history_user ON public.login_history USING btree (user_id, created_at DESC)` |
| `login_history` | `login_history_pkey` | `CREATE UNIQUE INDEX login_history_pkey ON public.login_history USING btree (id)` |
| `notifications` | `idx_notifications_unread` | `CREATE INDEX idx_notifications_unread ON public.notifications USING btree (user_id) WHERE (read_at IS NULL)` |
| `notifications` | `idx_notifications_user_created` | `CREATE INDEX idx_notifications_user_created ON public.notifications USING btree (user_id, created_at DESC)` |
| `notifications` | `notifications_audience_idx` | `CREATE INDEX notifications_audience_idx ON public.notifications USING btree (audience, created_at DESC)` |
| `notifications` | `notifications_order_id_idx` | `CREATE INDEX notifications_order_id_idx ON public.notifications USING btree (order_id)` |
| `notifications` | `notifications_pkey` | `CREATE UNIQUE INDEX notifications_pkey ON public.notifications USING btree (id)` |
| `notifications` | `notifications_user_idx` | `CREATE INDEX notifications_user_idx ON public.notifications USING btree (user_id, created_at DESC)` |
| `offer_items` | `idx_offer_items_sort` | `CREATE INDEX idx_offer_items_sort ON public.offer_items USING btree (sort_order)` |
| `offer_items` | `offer_items_pkey` | `CREATE UNIQUE INDEX offer_items_pkey ON public.offer_items USING btree (id)` |
| `onyx_config` | `onyx_config_pkey` | `CREATE UNIQUE INDEX onyx_config_pkey ON public.onyx_config USING btree (id)` |
| `onyx_sync_log` | `onyx_sync_log_pkey` | `CREATE UNIQUE INDEX onyx_sync_log_pkey ON public.onyx_sync_log USING btree (id)` |
| `order_items` | `idx_order_items_order` | `CREATE INDEX idx_order_items_order ON public.order_items USING btree (order_id)` |
| `order_items` | `idx_order_items_product` | `CREATE INDEX idx_order_items_product ON public.order_items USING btree (product_id)` |
| `order_items` | `order_items_pkey` | `CREATE UNIQUE INDEX order_items_pkey ON public.order_items USING btree (id)` |
| `order_status_history` | `idx_order_history_order` | `CREATE INDEX idx_order_history_order ON public.order_status_history USING btree (order_id, created_at)` |
| `order_status_history` | `idx_order_status_history_order` | `CREATE INDEX idx_order_status_history_order ON public.order_status_history USING btree (order_id, created_at DESC)` |
| `order_status_history` | `order_status_history_pkey` | `CREATE UNIQUE INDEX order_status_history_pkey ON public.order_status_history USING btree (id)` |
| `orders` | `idx_orders_created` | `CREATE INDEX idx_orders_created ON public.orders USING btree (created_at DESC)` |
| `orders` | `idx_orders_order_number` | `CREATE INDEX idx_orders_order_number ON public.orders USING btree (order_number DESC)` |
| `orders` | `idx_orders_status` | `CREATE INDEX idx_orders_status ON public.orders USING btree (status)` |
| `orders` | `idx_orders_status_created` | `CREATE INDEX idx_orders_status_created ON public.orders USING btree (status, created_at DESC) WHERE (deleted_at IS NULL)` |
| `orders` | `idx_orders_user` | `CREATE INDEX idx_orders_user ON public.orders USING btree (user_id)` |
| `orders` | `idx_orders_user_created` | `CREATE INDEX idx_orders_user_created ON public.orders USING btree (user_id, created_at DESC)` |
| `orders` | `orders_pkey` | `CREATE UNIQUE INDEX orders_pkey ON public.orders USING btree (id)` |
| `ownership_changes` | `ownership_changes_changed_at_idx` | `CREATE INDEX ownership_changes_changed_at_idx ON public.ownership_changes USING btree (changed_at DESC)` |
| `ownership_changes` | `ownership_changes_pkey` | `CREATE UNIQUE INDEX ownership_changes_pkey ON public.ownership_changes USING btree (id)` |
| `password_reset_requests` | `idx_pwreq_status` | `CREATE INDEX idx_pwreq_status ON public.password_reset_requests USING btree (status, created_at DESC)` |
| `password_reset_requests` | `password_reset_requests_pkey` | `CREATE UNIQUE INDEX password_reset_requests_pkey ON public.password_reset_requests USING btree (id)` |
| `product_prices` | `idx_product_prices_product_tier` | `CREATE INDEX idx_product_prices_product_tier ON public.product_prices USING btree (product_id, tier)` |
| `product_prices` | `product_prices_pkey` | `CREATE UNIQUE INDEX product_prices_pkey ON public.product_prices USING btree (id)` |
| `product_prices` | `product_prices_product_id_tier_key` | `CREATE UNIQUE INDEX product_prices_product_id_tier_key ON public.product_prices USING btree (product_id, tier)` |
| `product_prices` | `product_prices_product_tier_key` | `CREATE UNIQUE INDEX product_prices_product_tier_key ON public.product_prices USING btree (product_id, tier)` |
| `products` | `idx_products_active` | `CREATE INDEX idx_products_active ON public.products USING btree (is_active) WHERE (deleted_at IS NULL)` |
| `products` | `idx_products_active_featured` | `CREATE INDEX idx_products_active_featured ON public.products USING btree (is_featured) WHERE ((deleted_at IS NULL) AND (is_active = true))` |
| `products` | `idx_products_barcode` | `CREATE INDEX idx_products_barcode ON public.products USING btree (barcode)` |
| `products` | `idx_products_category` | `CREATE INDEX idx_products_category ON public.products USING btree (category_id) WHERE (deleted_at IS NULL)` |
| `products` | `idx_products_category_active` | `CREATE INDEX idx_products_category_active ON public.products USING btree (category_id) WHERE ((deleted_at IS NULL) AND (is_active = true))` |
| `products` | `idx_products_search` | `CREATE INDEX idx_products_search ON public.products USING gin (to_tsvector('simple'::regconfig, ((((((COALESCE(name, ''::text) || ' '::text) || COALESCE(description, ''::text)) || ' '::text) || COALESCE(barcode, ''::text)) || ' '::text) || COALESCE(sku, ''::text))))` |
| `products` | `idx_products_sku` | `CREATE INDEX idx_products_sku ON public.products USING btree (sku)` |
| `products` | `idx_products_stock` | `CREATE INDEX idx_products_stock ON public.products USING btree (stock)` |
| `products` | `idx_products_updated_at` | `CREATE INDEX idx_products_updated_at ON public.products USING btree (updated_at DESC)` |
| `products` | `products_customer_visible_idx` | `CREATE INDEX products_customer_visible_idx ON public.products USING btree (is_customer_visible) WHERE (is_customer_visible = true)` |
| `products` | `products_pkey` | `CREATE UNIQUE INDEX products_pkey ON public.products USING btree (id)` |
| `products` | `products_sku_key` | `CREATE UNIQUE INDEX products_sku_key ON public.products USING btree (sku)` |
| `profiles` | `idx_profiles_phone` | `CREATE INDEX idx_profiles_phone ON public.profiles USING btree (phone)` |
| `profiles` | `idx_profiles_tier_active` | `CREATE INDEX idx_profiles_tier_active ON public.profiles USING btree (tier, is_active) WHERE (archived_at IS NULL)` |
| `profiles` | `profiles_phone_key` | `CREATE UNIQUE INDEX profiles_phone_key ON public.profiles USING btree (phone)` |
| `profiles` | `profiles_pkey` | `CREATE UNIQUE INDEX profiles_pkey ON public.profiles USING btree (id)` |
| `stock_sync_snapshots` | `stock_sync_snapshots_pkey` | `CREATE UNIQUE INDEX stock_sync_snapshots_pkey ON public.stock_sync_snapshots USING btree (id)` |
| `user_devices` | `user_devices_pkey` | `CREATE UNIQUE INDEX user_devices_pkey ON public.user_devices USING btree (id)` |
| `user_devices` | `user_devices_user_id_key` | `CREATE UNIQUE INDEX user_devices_user_id_key ON public.user_devices USING btree (user_id)` |
| `user_roles` | `idx_user_roles_user` | `CREATE INDEX idx_user_roles_user ON public.user_roles USING btree (user_id)` |
| `user_roles` | `user_roles_pkey` | `CREATE UNIQUE INDEX user_roles_pkey ON public.user_roles USING btree (id)` |
| `user_roles` | `user_roles_user_id_role_key` | `CREATE UNIQUE INDEX user_roles_user_id_role_key ON public.user_roles USING btree (user_id, role)` |

## أخرى

- Realtime مفعّل على الطلبات/الإشعارات لتقليل الاستقصاء (polling).
- PWA + precache لتسريع الإقلاع البارد.
