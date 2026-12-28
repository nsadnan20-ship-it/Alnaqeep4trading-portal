# 05 — قاعدة البيانات

> Postgres (الخادم السحابي) — schema `public` — مُستخرج 2026-08-01 23:33 UTC

- الجداول: 44 | الأعمدة: 407 | الفهارس: 145 | المشغّلات: 35 | الدوال: 45 | السياسات: 84 | Views: 1 | Enums: 3

## أنواع Enum

- `app_role`: admin, customer, moderator, system_admin, manager, warehouse, accountant, customer_manager
- `customer_tier`: wholesale_wholesale, wholesale, retail
- `order_status`: pending, reviewing, confirmed, preparing, out_for_delivery, delivered, cancelled

## الجداول

### `admin_settings`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | integer | NO | `1` |
| `whatsapp_number` | text | NO | `''::text` |
| `store_name` | text | NO | `'محلات العامري'::text` |
| `currency_code` | text | NO | `'SAR'::text` |
| `currency_symbol` | text | NO | `'ر.س'::text` |
| `currency_decimals` | integer | NO | `2` |
| `daily_offer` | text | YES | `—` |
| `visibility_use_min_stock` | boolean | NO | `false` |
| `visibility_min_stock` | integer | NO | `0` |
| `visibility_use_whitelist` | boolean | NO | `false` |
| `low_stock_mode` | text | NO | `'percent'::text` |
| `low_stock_percent` | integer | NO | `10` |
| `low_stock_fixed` | integer | NO | `5` |
| `theme_preset` | text | NO | `'current'::text` |
| `theme_custom` | jsonb | YES | `—` |
| `subscription_owner_name` | text | YES | `—` |
| `subscription_owner_email` | text | YES | `—` |
| `workspace_name` | text | YES | `—` |
| `subscription_plan` | text | YES | `—` |

**الفهارس:**
- `admin_settings_pkey`: `CREATE UNIQUE INDEX admin_settings_pkey ON public.admin_settings USING btree (id)`

**السياسات:**
- `settings admin write` (ALL) للأدوار {authenticated}
- `auth read settings` (SELECT) للأدوار {authenticated}

### `ai_alerts`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `type` | text | NO | `—` |
| `severity` | text | NO | `'info'::text` |
| `title` | text | NO | `—` |
| `body` | text | YES | `—` |
| `meta` | jsonb | YES | `'{}'::jsonb` |
| `resolved_at` | timestamp with time zone | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |

**الفهارس:**
- `ai_alerts_pkey`: `CREATE UNIQUE INDEX ai_alerts_pkey ON public.ai_alerts USING btree (id)`
- `ai_alerts_created_idx`: `CREATE INDEX ai_alerts_created_idx ON public.ai_alerts USING btree (created_at DESC)`
- `idx_ai_alerts_open`: `CREATE INDEX idx_ai_alerts_open ON public.ai_alerts USING btree (created_at DESC) WHERE (resolved_at IS NULL)`

**السياسات:**
- `ai_alerts_admin_all` (ALL) للأدوار {authenticated}

### `ai_assistant_messages`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `user_id` | uuid | YES | `—` |
| `role` | text | NO | `—` |
| `content` | text | NO | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `user_id` → `auth.users.id` (ai_assistant_messages_user_id_fkey)

**الفهارس:**
- `ai_assistant_messages_pkey`: `CREATE UNIQUE INDEX ai_assistant_messages_pkey ON public.ai_assistant_messages USING btree (id)`
- `ai_assistant_user_idx`: `CREATE INDEX ai_assistant_user_idx ON public.ai_assistant_messages USING btree (user_id, created_at DESC)`

**السياسات:**
- `ai_assistant_admin_all` (ALL) للأدوار {authenticated}

### `ai_cashiers_snapshot`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `cashier_code` | text | NO | `—` |
| `cashier_name` | text | YES | `—` |
| `cashier_type` | text | YES | `—` |
| `movement_date` | date | NO | `'1970-01-01'::date` |
| `sent` | numeric | NO | `0` |
| `received` | numeric | NO | `0` |
| `pending` | numeric | NO | `0` |
| `balance` | numeric | NO | `0` |
| `variance` | numeric | NO | `0` |
| `reference` | text | NO | `''::text` |
| `snapshot_date` | date | NO | `CURRENT_DATE` |
| `batch_id` | uuid | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |

**الفهارس:**
- `ai_cashiers_snapshot_pkey`: `CREATE UNIQUE INDEX ai_cashiers_snapshot_pkey ON public.ai_cashiers_snapshot USING btree (id)`
- `idx_ai_cashiers_code`: `CREATE INDEX idx_ai_cashiers_code ON public.ai_cashiers_snapshot USING btree (cashier_code)`
- `idx_ai_cashiers_date`: `CREATE INDEX idx_ai_cashiers_date ON public.ai_cashiers_snapshot USING btree (movement_date DESC)`
- `ai_cashiers_snapshot_key`: `CREATE UNIQUE INDEX ai_cashiers_snapshot_key ON public.ai_cashiers_snapshot USING btree (cashier_code, movement_date, reference)`

**السياسات:**
- `admins manage cashiers snapshot` (ALL) للأدوار {authenticated}

### `ai_customer_receivables_snapshot`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `customer_code` | text | NO | `—` |
| `customer_name` | text | YES | `—` |
| `invoice_ref` | text | NO | `''::text` |
| `due_date` | date | YES | `—` |
| `amount` | numeric | NO | `0` |
| `snapshot_date` | date | NO | `CURRENT_DATE` |
| `batch_id` | uuid | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |

**الفهارس:**
- `ai_customer_receivables_snapshot_pkey`: `CREATE UNIQUE INDEX ai_customer_receivables_snapshot_pkey ON public.ai_customer_receivables_snapshot USING btree (id)`
- `ai_receivables_customer_idx`: `CREATE INDEX ai_receivables_customer_idx ON public.ai_customer_receivables_snapshot USING btree (customer_code)`
- `ai_receivables_due_idx`: `CREATE INDEX ai_receivables_due_idx ON public.ai_customer_receivables_snapshot USING btree (due_date)`
- `ai_customer_receivables_snapshot_key`: `CREATE UNIQUE INDEX ai_customer_receivables_snapshot_key ON public.ai_customer_receivables_snapshot USING btree (customer_code, invoice_ref)`
- `idx_ai_recv_due`: `CREATE INDEX idx_ai_recv_due ON public.ai_customer_receivables_snapshot USING btree (due_date)`

**السياسات:**
- `ai_receivables_admin_all` (ALL) للأدوار {authenticated}

### `ai_customers_snapshot`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `batch_id` | uuid | NO | `—` |
| `code` | text | NO | `—` |
| `name` | text | YES | `—` |
| `phone` | text | YES | `—` |
| `city` | text | YES | `—` |
| `tier` | text | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `batch_id` → `ai_sync_batches.id` (ai_customers_snapshot_batch_id_fkey)

**الفهارس:**
- `ai_customers_snapshot_pkey`: `CREATE UNIQUE INDEX ai_customers_snapshot_pkey ON public.ai_customers_snapshot USING btree (id)`
- `ai_customers_code_idx`: `CREATE INDEX ai_customers_code_idx ON public.ai_customers_snapshot USING btree (code)`
- `ai_customers_snapshot_code_key`: `CREATE UNIQUE INDEX ai_customers_snapshot_code_key ON public.ai_customers_snapshot USING btree (code)`

**السياسات:**
- `ai_customers_admin_all` (ALL) للأدوار {authenticated}

### `ai_products_snapshot`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `batch_id` | uuid | NO | `—` |
| `sku` | text | NO | `—` |
| `name` | text | YES | `—` |
| `unit` | text | YES | `—` |
| `category` | text | YES | `—` |
| `price` | numeric | YES | `—` |
| `cost` | numeric | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `batch_id` → `ai_sync_batches.id` (ai_products_snapshot_batch_id_fkey)

**الفهارس:**
- `ai_products_sku_idx`: `CREATE INDEX ai_products_sku_idx ON public.ai_products_snapshot USING btree (sku)`
- `ai_products_batch_idx`: `CREATE INDEX ai_products_batch_idx ON public.ai_products_snapshot USING btree (batch_id)`
- `ai_products_snapshot_pkey`: `CREATE UNIQUE INDEX ai_products_snapshot_pkey ON public.ai_products_snapshot USING btree (id)`
- `ai_products_snapshot_sku_key`: `CREATE UNIQUE INDEX ai_products_snapshot_sku_key ON public.ai_products_snapshot USING btree (sku)`
- `idx_ai_products_sku`: `CREATE INDEX idx_ai_products_sku ON public.ai_products_snapshot USING btree (sku)`

**السياسات:**
- `ai_products_admin_all` (ALL) للأدوار {authenticated}

### `ai_purchases_snapshot`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `batch_id` | uuid | NO | `—` |
| `sku` | text | NO | `—` |
| `purchase_date` | date | NO | `'1970-01-01'::date` |
| `quantity` | numeric | YES | `0` |
| `cost` | numeric | YES | `0` |
| `total` | numeric | YES | `0` |
| `supplier_code` | text | NO | `''::text` |
| `created_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `batch_id` → `ai_sync_batches.id` (ai_purchases_snapshot_batch_id_fkey)

**الفهارس:**
- `ai_purchases_snapshot_pkey`: `CREATE UNIQUE INDEX ai_purchases_snapshot_pkey ON public.ai_purchases_snapshot USING btree (id)`
- `ai_purch_batch_idx`: `CREATE INDEX ai_purch_batch_idx ON public.ai_purchases_snapshot USING btree (batch_id)`
- `ai_purch_sku_date_idx`: `CREATE INDEX ai_purch_sku_date_idx ON public.ai_purchases_snapshot USING btree (sku, purchase_date)`
- `ai_purchases_snapshot_key`: `CREATE UNIQUE INDEX ai_purchases_snapshot_key ON public.ai_purchases_snapshot USING btree (sku, purchase_date, supplier_code)`
- `idx_ai_purchases_sku_date`: `CREATE INDEX idx_ai_purchases_sku_date ON public.ai_purchases_snapshot USING btree (sku, purchase_date DESC)`

**السياسات:**
- `ai_purch_admin_all` (ALL) للأدوار {authenticated}

### `ai_sales_snapshot`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `batch_id` | uuid | NO | `—` |
| `sku` | text | NO | `—` |
| `sale_date` | date | NO | `—` |
| `quantity` | numeric | YES | `0` |
| `revenue` | numeric | YES | `0` |
| `customer_code` | text | NO | `''::text` |
| `created_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `batch_id` → `ai_sync_batches.id` (ai_sales_snapshot_batch_id_fkey)

**الفهارس:**
- `ai_sales_snapshot_pkey`: `CREATE UNIQUE INDEX ai_sales_snapshot_pkey ON public.ai_sales_snapshot USING btree (id)`
- `ai_sales_sku_date_idx`: `CREATE INDEX ai_sales_sku_date_idx ON public.ai_sales_snapshot USING btree (sku, sale_date)`
- `ai_sales_batch_idx`: `CREATE INDEX ai_sales_batch_idx ON public.ai_sales_snapshot USING btree (batch_id)`
- `ai_sales_date_idx`: `CREATE INDEX ai_sales_date_idx ON public.ai_sales_snapshot USING btree (sale_date)`
- `ai_sales_snapshot_key`: `CREATE UNIQUE INDEX ai_sales_snapshot_key ON public.ai_sales_snapshot USING btree (sku, sale_date, customer_code)`
- `idx_ai_sales_sku_date`: `CREATE INDEX idx_ai_sales_sku_date ON public.ai_sales_snapshot USING btree (sku, sale_date DESC)`

**السياسات:**
- `ai_sales_admin_all` (ALL) للأدوار {authenticated}

### `ai_stock_latest_by_sku`

- RLS: غير مفعّل | المفتاح الأساسي: —

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `sku` | text | YES | `—` |
| `total_qty` | numeric | YES | `—` |
| `last_snapshot` | timestamp with time zone | YES | `—` |

### `ai_stock_movements_snapshot`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `batch_id` | uuid | NO | `—` |
| `sku` | text | NO | `—` |
| `movement_date` | date | NO | `'1970-01-01'::date` |
| `movement_type` | text | NO | `''::text` |
| `qty_in` | numeric | YES | `0` |
| `qty_out` | numeric | YES | `0` |
| `balance` | numeric | YES | `—` |
| `warehouse` | text | YES | `—` |
| `reference` | text | NO | `''::text` |
| `created_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `batch_id` → `ai_sync_batches.id` (ai_stock_movements_snapshot_batch_id_fkey)

**الفهارس:**
- `ai_stock_movements_snapshot_pkey`: `CREATE UNIQUE INDEX ai_stock_movements_snapshot_pkey ON public.ai_stock_movements_snapshot USING btree (id)`
- `ai_moves_batch_idx`: `CREATE INDEX ai_moves_batch_idx ON public.ai_stock_movements_snapshot USING btree (batch_id)`
- `ai_moves_sku_date_idx`: `CREATE INDEX ai_moves_sku_date_idx ON public.ai_stock_movements_snapshot USING btree (sku, movement_date)`
- `ai_stock_movements_snapshot_key`: `CREATE UNIQUE INDEX ai_stock_movements_snapshot_key ON public.ai_stock_movements_snapshot USING btree (sku, movement_date, movement_type, reference)`
- `idx_ai_movements_sku_date`: `CREATE INDEX idx_ai_movements_sku_date ON public.ai_stock_movements_snapshot USING btree (sku, movement_date DESC)`

**السياسات:**
- `ai_moves_admin_all` (ALL) للأدوار {authenticated}

### `ai_stock_snapshot`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `batch_id` | uuid | NO | `—` |
| `sku` | text | NO | `—` |
| `warehouse` | text | NO | `''::text` |
| `quantity` | numeric | YES | `0` |
| `snapshot_date` | date | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `batch_id` → `ai_sync_batches.id` (ai_stock_snapshot_batch_id_fkey)

**الفهارس:**
- `ai_stock_snapshot_pkey`: `CREATE UNIQUE INDEX ai_stock_snapshot_pkey ON public.ai_stock_snapshot USING btree (id)`
- `ai_stock_sku_idx`: `CREATE INDEX ai_stock_sku_idx ON public.ai_stock_snapshot USING btree (sku)`
- `ai_stock_batch_idx`: `CREATE INDEX ai_stock_batch_idx ON public.ai_stock_snapshot USING btree (batch_id)`
- `ai_stock_snapshot_key`: `CREATE UNIQUE INDEX ai_stock_snapshot_key ON public.ai_stock_snapshot USING btree (sku, warehouse)`
- `idx_ai_stock_sku`: `CREATE INDEX idx_ai_stock_sku ON public.ai_stock_snapshot USING btree (sku)`
- `idx_ai_stock_batch`: `CREATE INDEX idx_ai_stock_batch ON public.ai_stock_snapshot USING btree (batch_id)`

**السياسات:**
- `ai_stock_admin_all` (ALL) للأدوار {authenticated}

### `ai_supplier_obligations_snapshot`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `supplier_code` | text | NO | `—` |
| `supplier_name` | text | YES | `—` |
| `invoice_ref` | text | NO | `''::text` |
| `due_date` | date | YES | `—` |
| `amount` | numeric | NO | `0` |
| `snapshot_date` | date | NO | `CURRENT_DATE` |
| `batch_id` | uuid | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |

**الفهارس:**
- `ai_supplier_obligations_snapshot_key`: `CREATE UNIQUE INDEX ai_supplier_obligations_snapshot_key ON public.ai_supplier_obligations_snapshot USING btree (supplier_code, invoice_ref)`
- `ai_supplier_obligations_snapshot_pkey`: `CREATE UNIQUE INDEX ai_supplier_obligations_snapshot_pkey ON public.ai_supplier_obligations_snapshot USING btree (id)`
- `idx_ai_supplier_obl_due`: `CREATE INDEX idx_ai_supplier_obl_due ON public.ai_supplier_obligations_snapshot USING btree (due_date)`
- `idx_ai_supplier_obl_supplier`: `CREATE INDEX idx_ai_supplier_obl_supplier ON public.ai_supplier_obligations_snapshot USING btree (supplier_code)`
- `idx_ai_oblig_due`: `CREATE INDEX idx_ai_oblig_due ON public.ai_supplier_obligations_snapshot USING btree (due_date)`

**السياسات:**
- `admins manage supplier obligations` (ALL) للأدوار {authenticated}

### `ai_sync_batches`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `uploaded_by` | uuid | YES | `—` |
| `source` | text | NO | `'onyx_pro'::text` |
| `data_type` | text | NO | `—` |
| `period_start` | date | YES | `—` |
| `period_end` | date | YES | `—` |
| `rows_count` | integer | YES | `0` |
| `notes` | text | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `source_kind` | text | NO | `'manual'::text` |

**المفاتيح الأجنبية:**
- `uploaded_by` → `auth.users.id` (ai_sync_batches_uploaded_by_fkey)

**الفهارس:**
- `ai_sync_batches_pkey`: `CREATE UNIQUE INDEX ai_sync_batches_pkey ON public.ai_sync_batches USING btree (id)`

**السياسات:**
- `ai_batches_admin_all` (ALL) للأدوار {authenticated}
- `ai_batches_uploader_select` (SELECT) للأدوار {authenticated}

### `ai_tasks`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `title` | text | NO | `—` |
| `description` | text | YES | `—` |
| `priority` | text | NO | `'medium'::text` |
| `status` | text | NO | `'pending'::text` |
| `assigned_to` | uuid | YES | `—` |
| `due_date` | date | YES | `—` |
| `source` | text | YES | `—` |
| `meta` | jsonb | YES | `'{}'::jsonb` |
| `created_by` | uuid | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `updated_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `assigned_to` → `auth.users.id` (ai_tasks_assigned_to_fkey)
- `created_by` → `auth.users.id` (ai_tasks_created_by_fkey)

**الفهارس:**
- `ai_tasks_pkey`: `CREATE UNIQUE INDEX ai_tasks_pkey ON public.ai_tasks USING btree (id)`
- `ai_tasks_status_idx`: `CREATE INDEX ai_tasks_status_idx ON public.ai_tasks USING btree (status)`
- `idx_ai_tasks_status`: `CREATE INDEX idx_ai_tasks_status ON public.ai_tasks USING btree (status, due_date)`

**المشغّلات:**
- `trg_ai_tasks_updated` — BEFORE UPDATE → `EXECUTE FUNCTION update_updated_at()`

**السياسات:**
- `ai_tasks_admin_all` (ALL) للأدوار {authenticated}

### `audit_logs`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `actor_id` | uuid | YES | `—` |
| `actor_name` | text | YES | `—` |
| `action` | text | NO | `—` |
| `entity` | text | NO | `—` |
| `entity_id` | text | YES | `—` |
| `meta` | jsonb | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `old_value` | jsonb | YES | `—` |
| `new_value` | jsonb | YES | `—` |
| `ip_address` | text | YES | `—` |
| `user_agent` | text | YES | `—` |

**المفاتيح الأجنبية:**
- `actor_id` → `auth.users.id` (audit_logs_actor_id_fkey)

**الفهارس:**
- `audit_logs_pkey`: `CREATE UNIQUE INDEX audit_logs_pkey ON public.audit_logs USING btree (id)`
- `audit_logs_created_at_idx`: `CREATE INDEX audit_logs_created_at_idx ON public.audit_logs USING btree (created_at DESC)`
- `idx_audit_logs_created_at`: `CREATE INDEX idx_audit_logs_created_at ON public.audit_logs USING btree (created_at DESC)`
- `idx_audit_logs_entity`: `CREATE INDEX idx_audit_logs_entity ON public.audit_logs USING btree (entity, entity_id)`
- `idx_audit_logs_actor`: `CREATE INDEX idx_audit_logs_actor ON public.audit_logs USING btree (actor_id)`
- `idx_audit_logs_created`: `CREATE INDEX idx_audit_logs_created ON public.audit_logs USING btree (created_at DESC)`

**السياسات:**
- `audit insert own` (INSERT) للأدوار {authenticated}
- `audit read admin` (SELECT) للأدوار {authenticated}

### `categories`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `name` | text | NO | `—` |
| `image_url` | text | YES | `—` |
| `sort_order` | integer | NO | `0` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `parent_id` | uuid | YES | `—` |

**المفاتيح الأجنبية:**
- `parent_id` → `categories.id` (categories_parent_id_fkey)

**الفهارس:**
- `categories_pkey`: `CREATE UNIQUE INDEX categories_pkey ON public.categories USING btree (id)`
- `idx_categories_parent_id`: `CREATE INDEX idx_categories_parent_id ON public.categories USING btree (parent_id)`
- `categories_name_key`: `CREATE UNIQUE INDEX categories_name_key ON public.categories USING btree (name)`
- `idx_categories_parent_sort`: `CREATE INDEX idx_categories_parent_sort ON public.categories USING btree (parent_id, sort_order)`

**المشغّلات:**
- `trg_audit_categories` — AFTER DELETE → `EXECUTE FUNCTION audit_trigger_fn('category')`
- `trg_audit_categories` — AFTER INSERT → `EXECUTE FUNCTION audit_trigger_fn('category')`
- `trg_audit_categories` — AFTER UPDATE → `EXECUTE FUNCTION audit_trigger_fn('category')`

**السياسات:**
- `catalog manage categories` (ALL) للأدوار {authenticated}
- `auth read categories` (SELECT) للأدوار {authenticated}

### `dev_ai_audit`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `actor_id` | uuid | YES | `—` |
| `action` | text | NO | `—` |
| `entity` | text | YES | `—` |
| `entity_id` | text | YES | `—` |
| `meta` | jsonb | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `actor_id` → `auth.users.id` (dev_ai_audit_actor_id_fkey)

**الفهارس:**
- `dev_ai_audit_pkey`: `CREATE UNIQUE INDEX dev_ai_audit_pkey ON public.dev_ai_audit USING btree (id)`
- `idx_dev_ai_audit_created`: `CREATE INDEX idx_dev_ai_audit_created ON public.dev_ai_audit USING btree (created_at DESC)`

**السياسات:**
- `dev_ai_audit_admin_insert` (INSERT) للأدوار {authenticated}
- `dev_ai_audit_admin_read` (SELECT) للأدوار {authenticated}

### `dev_ai_conversations`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `user_id` | uuid | NO | `—` |
| `title` | text | NO | `'محادثة جديدة'::text` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `updated_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `user_id` → `auth.users.id` (dev_ai_conversations_user_id_fkey)

**الفهارس:**
- `dev_ai_conversations_pkey`: `CREATE UNIQUE INDEX dev_ai_conversations_pkey ON public.dev_ai_conversations USING btree (id)`

**المشغّلات:**
- `trg_dev_ai_conv_updated` — BEFORE UPDATE → `EXECUTE FUNCTION update_updated_at()`

**السياسات:**
- `dev_ai_conv_admin_all` (ALL) للأدوار {authenticated}

### `dev_ai_messages`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `conversation_id` | uuid | NO | `—` |
| `role` | text | NO | `—` |
| `content` | text | NO | `—` |
| `meta` | jsonb | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `conversation_id` → `dev_ai_conversations.id` (dev_ai_messages_conversation_id_fkey)

**الفهارس:**
- `dev_ai_messages_pkey`: `CREATE UNIQUE INDEX dev_ai_messages_pkey ON public.dev_ai_messages USING btree (id)`
- `idx_dev_ai_messages_conv`: `CREATE INDEX idx_dev_ai_messages_conv ON public.dev_ai_messages USING btree (conversation_id, created_at)`

**السياسات:**
- `dev_ai_msg_admin_all` (ALL) للأدوار {authenticated}

### `dev_ai_patches`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `conversation_id` | uuid | YES | `—` |
| `title` | text | NO | `—` |
| `description` | text | YES | `—` |
| `files_touched` | jsonb | NO | `'[]'::jsonb` |
| `diff` | text | YES | `—` |
| `risk_level` | text | NO | `'low'::text` |
| `category` | text | YES | `—` |
| `status` | text | NO | `'proposed'::text` |
| `github_pr_url` | text | YES | `—` |
| `github_pr_number` | integer | YES | `—` |
| `github_branch` | text | YES | `—` |
| `tests_status` | text | YES | `—` |
| `tests_output` | text | YES | `—` |
| `created_by` | uuid | NO | `'00000000-0000-0000-0000-000000000000'::uuid` |
| `decided_by` | uuid | YES | `—` |
| `decision_reason` | text | YES | `—` |
| `decided_at` | timestamp with time zone | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `updated_at` | timestamp with time zone | NO | `now()` |
| `files_changes` | jsonb | NO | `'[]'::jsonb` |
| `execution_mode` | text | NO | `'patch'::text` |
| `commit_sha` | text | YES | `—` |
| `test_results` | jsonb | YES | `—` |
| `safety_report` | jsonb | YES | `—` |
| `preflight_status` | text | NO | `'pending'::text` |
| `preflight_at` | timestamp with time zone | YES | `—` |

**المفاتيح الأجنبية:**
- `conversation_id` → `dev_ai_conversations.id` (dev_ai_patches_conversation_id_fkey)
- `created_by` → `auth.users.id` (dev_ai_patches_created_by_fkey)
- `decided_by` → `auth.users.id` (dev_ai_patches_decided_by_fkey)

**الفهارس:**
- `dev_ai_patches_pkey`: `CREATE UNIQUE INDEX dev_ai_patches_pkey ON public.dev_ai_patches USING btree (id)`
- `idx_dev_ai_patches_status`: `CREATE INDEX idx_dev_ai_patches_status ON public.dev_ai_patches USING btree (status, created_at DESC)`

**المشغّلات:**
- `trg_dev_ai_patches_updated` — BEFORE UPDATE → `EXECUTE FUNCTION update_updated_at()`

**السياسات:**
- `dev_ai_patches_admin_all` (ALL) للأدوار {authenticated}

### `dev_ai_settings`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | integer | NO | `1` |
| `github_owner` | text | YES | `—` |
| `github_repo` | text | YES | `—` |
| `github_default_branch` | text | YES | `'main'::text` |
| `auto_run_tests` | boolean | NO | `true` |
| `require_approval` | boolean | NO | `true` |
| `updated_by` | uuid | YES | `—` |
| `updated_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `updated_by` → `auth.users.id` (dev_ai_settings_updated_by_fkey)

**الفهارس:**
- `dev_ai_settings_pkey`: `CREATE UNIQUE INDEX dev_ai_settings_pkey ON public.dev_ai_settings USING btree (id)`

**السياسات:**
- `dev_ai_settings_admin_all` (ALL) للأدوار {authenticated}

### `device_change_requests`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `user_id` | uuid | NO | `—` |
| `device_id` | text | NO | `—` |
| `device_label` | text | YES | `—` |
| `user_agent` | text | YES | `—` |
| `status` | text | NO | `'pending'::text` |
| `decision_reason` | text | YES | `—` |
| `decided_by` | uuid | YES | `—` |
| `decided_at` | timestamp with time zone | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `updated_at` | timestamp with time zone | NO | `now()` |

**الفهارس:**
- `device_change_requests_pkey`: `CREATE UNIQUE INDEX device_change_requests_pkey ON public.device_change_requests USING btree (id)`
- `device_change_requests_pending_uniq`: `CREATE UNIQUE INDEX device_change_requests_pending_uniq ON public.device_change_requests USING btree (user_id, device_id) WHERE (status = 'pending'::text)`
- `device_change_requests_status_idx`: `CREATE INDEX device_change_requests_status_idx ON public.device_change_requests USING btree (status, created_at DESC)`

**المشغّلات:**
- `device_change_requests_updated_at` — BEFORE UPDATE → `EXECUTE FUNCTION update_updated_at()`

**السياسات:**
- `own requests read` (SELECT) للأدوار {authenticated}
- `staff read requests` (SELECT) للأدوار {authenticated}

### `error_logs`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `user_id` | uuid | YES | `—` |
| `level` | text | NO | `'error'::text` |
| `source` | text | NO | `'client'::text` |
| `message` | text | NO | `—` |
| `stack` | text | YES | `—` |
| `url` | text | YES | `—` |
| `user_agent` | text | YES | `—` |
| `meta` | jsonb | YES | `—` |
| `resolved` | boolean | NO | `false` |
| `created_at` | timestamp with time zone | NO | `now()` |

**الفهارس:**
- `error_logs_pkey`: `CREATE UNIQUE INDEX error_logs_pkey ON public.error_logs USING btree (id)`
- `idx_error_logs_created_at`: `CREATE INDEX idx_error_logs_created_at ON public.error_logs USING btree (created_at DESC)`
- `idx_error_logs_resolved`: `CREATE INDEX idx_error_logs_resolved ON public.error_logs USING btree (resolved, created_at DESC)`
- `idx_error_logs_level`: `CREATE INDEX idx_error_logs_level ON public.error_logs USING btree (level)`
- `idx_error_logs_created`: `CREATE INDEX idx_error_logs_created ON public.error_logs USING btree (created_at DESC) WHERE (resolved = false)`

**السياسات:**
- `staff_can_read_errors` (SELECT) للأدوار {authenticated}
- `admins_can_update_errors` (UPDATE) للأدوار {authenticated}
- `system_admin_can_delete_errors` (DELETE) للأدوار {authenticated}
- `authenticated_can_report_errors` (INSERT) للأدوار {authenticated}

### `import_job_rows`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | bigint | NO | `nextval('import_job_rows_id_seq'::regclass)` |
| `job_id` | uuid | NO | `—` |
| `row_index` | integer | NO | `—` |
| `kind` | text | NO | `—` |
| `reason` | text | NO | `—` |
| `raw` | jsonb | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `job_id` → `import_jobs.id` (import_job_rows_job_id_fkey)

**الفهارس:**
- `import_job_rows_pkey`: `CREATE UNIQUE INDEX import_job_rows_pkey ON public.import_job_rows USING btree (id)`
- `idx_import_job_rows_job`: `CREATE INDEX idx_import_job_rows_job ON public.import_job_rows USING btree (job_id)`

**السياسات:**
- `admins_read_import_job_rows` (SELECT) للأدوار {authenticated}
- `admins_insert_import_job_rows` (INSERT) للأدوار {authenticated}

### `import_jobs`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `user_id` | uuid | YES | `—` |
| `source` | text | NO | `'ui'::text` |
| `table_name` | text | NO | `—` |
| `file_name` | text | YES | `—` |
| `file_size` | bigint | YES | `—` |
| `file_hash` | text | YES | `—` |
| `status` | text | NO | `'queued'::text` |
| `mode` | text | NO | `'apply'::text` |
| `strict` | boolean | NO | `false` |
| `delete_missing` | boolean | NO | `false` |
| `chunk_size` | integer | NO | `500` |
| `started_at` | timestamp with time zone | YES | `—` |
| `finished_at` | timestamp with time zone | YES | `—` |
| `duration_ms` | integer | YES | `—` |
| `rows_read` | integer | NO | `0` |
| `rows_inserted` | integer | NO | `0` |
| `rows_updated` | integer | NO | `0` |
| `rows_skipped` | integer | NO | `0` |
| `rows_duplicated` | integer | NO | `0` |
| `rows_failed` | integer | NO | `0` |
| `resume_cursor` | integer | NO | `0` |
| `cancelled_at` | timestamp with time zone | YES | `—` |
| `error_summary` | text | YES | `—` |
| `meta` | jsonb | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `updated_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `user_id` → `auth.users.id` (import_jobs_user_id_fkey)

**الفهارس:**
- `import_jobs_pkey`: `CREATE UNIQUE INDEX import_jobs_pkey ON public.import_jobs USING btree (id)`
- `idx_import_jobs_user`: `CREATE INDEX idx_import_jobs_user ON public.import_jobs USING btree (user_id)`
- `idx_import_jobs_table`: `CREATE INDEX idx_import_jobs_table ON public.import_jobs USING btree (table_name)`
- `idx_import_jobs_status`: `CREATE INDEX idx_import_jobs_status ON public.import_jobs USING btree (status)`
- `idx_import_jobs_created`: `CREATE INDEX idx_import_jobs_created ON public.import_jobs USING btree (created_at DESC)`

**المشغّلات:**
- `trg_import_jobs_updated` — BEFORE UPDATE → `EXECUTE FUNCTION update_updated_at()`

**السياسات:**
- `admins_read_import_jobs` (SELECT) للأدوار {authenticated}
- `admins_write_import_jobs` (INSERT) للأدوار {authenticated}
- `admins_update_import_jobs` (UPDATE) للأدوار {authenticated}

### `import_locks`

- RLS: مفعّل | المفتاح الأساسي: table_name

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `table_name` | text | NO | `—` |
| `job_id` | uuid | NO | `—` |
| `locked_by` | uuid | YES | `—` |
| `locked_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `job_id` → `import_jobs.id` (import_locks_job_id_fkey)

**الفهارس:**
- `import_locks_pkey`: `CREATE UNIQUE INDEX import_locks_pkey ON public.import_locks USING btree (table_name)`

**السياسات:**
- `admins_manage_import_locks` (ALL) للأدوار {authenticated}

### `import_snapshots`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `job_id` | uuid | NO | `—` |
| `table_name` | text | NO | `—` |
| `rows_backed_up` | integer | NO | `0` |
| `payload` | jsonb | NO | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `job_id` → `import_jobs.id` (import_snapshots_job_id_fkey)

**الفهارس:**
- `import_snapshots_pkey`: `CREATE UNIQUE INDEX import_snapshots_pkey ON public.import_snapshots USING btree (id)`
- `idx_import_snapshots_job`: `CREATE INDEX idx_import_snapshots_job ON public.import_snapshots USING btree (job_id)`

**السياسات:**
- `admins_read_import_snapshots` (SELECT) للأدوار {authenticated}
- `admins_write_import_snapshots` (INSERT) للأدوار {authenticated}

### `login_history`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `user_id` | uuid | NO | `—` |
| `ip_address` | text | YES | `—` |
| `user_agent` | text | YES | `—` |
| `device` | text | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `user_id` → `auth.users.id` (login_history_user_id_fkey)

**الفهارس:**
- `login_history_pkey`: `CREATE UNIQUE INDEX login_history_pkey ON public.login_history USING btree (id)`
- `idx_login_history_user`: `CREATE INDEX idx_login_history_user ON public.login_history USING btree (user_id, created_at DESC)`

**السياسات:**
- `insert own login` (INSERT) للأدوار {authenticated}
- `own login history` (SELECT) للأدوار {authenticated}

### `notifications`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `user_id` | uuid | YES | `—` |
| `audience` | text | NO | `'user'::text` |
| `tier` | USER-DEFINED | YES | `—` |
| `title` | text | NO | `—` |
| `body` | text | YES | `—` |
| `read_at` | timestamp with time zone | YES | `—` |
| `created_by` | uuid | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `order_id` | uuid | YES | `—` |

**المفاتيح الأجنبية:**
- `user_id` → `auth.users.id` (notifications_user_id_fkey)
- `created_by` → `auth.users.id` (notifications_created_by_fkey)
- `order_id` → `orders.id` (notifications_order_id_fkey)

**الفهارس:**
- `notifications_pkey`: `CREATE UNIQUE INDEX notifications_pkey ON public.notifications USING btree (id)`
- `notifications_user_idx`: `CREATE INDEX notifications_user_idx ON public.notifications USING btree (user_id, created_at DESC)`
- `notifications_audience_idx`: `CREATE INDEX notifications_audience_idx ON public.notifications USING btree (audience, created_at DESC)`
- `notifications_order_id_idx`: `CREATE INDEX notifications_order_id_idx ON public.notifications USING btree (order_id)`
- `idx_notifications_user_created`: `CREATE INDEX idx_notifications_user_created ON public.notifications USING btree (user_id, created_at DESC)`
- `idx_notifications_unread`: `CREATE INDEX idx_notifications_unread ON public.notifications USING btree (user_id) WHERE (read_at IS NULL)`

**السياسات:**
- `notif read own or staff` (SELECT) للأدوار {authenticated}
- `notif staff insert` (INSERT) للأدوار {authenticated}
- `notif update own or staff` (UPDATE) للأدوار {authenticated}
- `notif admin delete` (DELETE) للأدوار {authenticated}

### `offer_items`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `product_id` | uuid | YES | `—` |
| `label` | text | NO | `—` |
| `price` | numeric | YES | `—` |
| `sort_order` | integer | NO | `0` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `expires_at` | timestamp with time zone | YES | `—` |

**المفاتيح الأجنبية:**
- `product_id` → `products.id` (offer_items_product_id_fkey)

**الفهارس:**
- `offer_items_pkey`: `CREATE UNIQUE INDEX offer_items_pkey ON public.offer_items USING btree (id)`
- `idx_offer_items_sort`: `CREATE INDEX idx_offer_items_sort ON public.offer_items USING btree (sort_order)`

**السياسات:**
- `offer_items manage` (ALL) للأدوار {authenticated}
- `offer_items read` (SELECT) للأدوار {authenticated}

### `onyx_config`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `enabled` | boolean | NO | `false` |
| `api_key_hash` | text | YES | `—` |
| `last_rotated_at` | timestamp with time zone | YES | `—` |
| `notes` | text | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `updated_at` | timestamp with time zone | NO | `now()` |

**الفهارس:**
- `onyx_config_pkey`: `CREATE UNIQUE INDEX onyx_config_pkey ON public.onyx_config USING btree (id)`

**المشغّلات:**
- `trg_onyx_config_updated` — BEFORE UPDATE → `EXECUTE FUNCTION update_updated_at()`

**السياسات:**
- `Admins manage onyx_config` (ALL) للأدوار {authenticated}

### `onyx_sync_log`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `dataset` | text | NO | `—` |
| `status` | text | NO | `—` |
| `rows_received` | integer | YES | `0` |
| `rows_written` | integer | YES | `0` |
| `source_ip` | text | YES | `—` |
| `error_message` | text | YES | `—` |
| `meta` | jsonb | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |

**الفهارس:**
- `onyx_sync_log_pkey`: `CREATE UNIQUE INDEX onyx_sync_log_pkey ON public.onyx_sync_log USING btree (id)`

**السياسات:**
- `Admins view onyx_sync_log` (SELECT) للأدوار {authenticated}

### `order_items`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `order_id` | uuid | NO | `—` |
| `product_id` | uuid | NO | `—` |
| `product_name` | text | NO | `—` |
| `quantity` | integer | NO | `—` |
| `unit_price` | numeric | NO | `—` |
| `subtotal` | numeric | NO | `—` |

**المفاتيح الأجنبية:**
- `order_id` → `orders.id` (order_items_order_id_fkey)
- `product_id` → `products.id` (order_items_product_id_fkey)

**الفهارس:**
- `order_items_pkey`: `CREATE UNIQUE INDEX order_items_pkey ON public.order_items USING btree (id)`
- `idx_order_items_order`: `CREATE INDEX idx_order_items_order ON public.order_items USING btree (order_id)`
- `idx_order_items_product`: `CREATE INDEX idx_order_items_product ON public.order_items USING btree (product_id)`

**السياسات:**
- `order_items read own or staff` (SELECT) للأدوار {authenticated}
- `order_items staff manage` (ALL) للأدوار {authenticated}
- `insert own order items` (INSERT) للأدوار {authenticated}

### `order_status_history`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `order_id` | uuid | NO | `—` |
| `status` | USER-DEFINED | NO | `—` |
| `note` | text | YES | `—` |
| `changed_by` | uuid | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |

**المفاتيح الأجنبية:**
- `order_id` → `orders.id` (order_status_history_order_id_fkey)
- `changed_by` → `auth.users.id` (order_status_history_changed_by_fkey)

**الفهارس:**
- `order_status_history_pkey`: `CREATE UNIQUE INDEX order_status_history_pkey ON public.order_status_history USING btree (id)`
- `idx_order_history_order`: `CREATE INDEX idx_order_history_order ON public.order_status_history USING btree (order_id, created_at)`
- `idx_order_status_history_order`: `CREATE INDEX idx_order_status_history_order ON public.order_status_history USING btree (order_id, created_at DESC)`

**السياسات:**
- `timeline read own or staff` (SELECT) للأدوار {authenticated}
- `timeline insert staff or owner` (INSERT) للأدوار {authenticated}

### `orders`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `user_id` | uuid | NO | `—` |
| `order_number` | integer | NO | `nextval('orders_order_number_seq'::regclass)` |
| `status` | USER-DEFINED | NO | `'pending'::order_status` |
| `total` | numeric | NO | `0` |
| `tier` | USER-DEFINED | NO | `—` |
| `notes` | text | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `updated_at` | timestamp with time zone | NO | `now()` |
| `order_code` | text | YES | `—` |
| `deleted_at` | timestamp with time zone | YES | `—` |
| `rating` | smallint | YES | `—` |
| `feedback` | text | YES | `—` |
| `rated_at` | timestamp with time zone | YES | `—` |
| `cancel_reason` | text | YES | `—` |

**المفاتيح الأجنبية:**
- `user_id` → `auth.users.id` (orders_user_id_fkey)
- `user_id` → `profiles.id` (orders_user_id_profiles_fkey)

**الفهارس:**
- `orders_pkey`: `CREATE UNIQUE INDEX orders_pkey ON public.orders USING btree (id)`
- `idx_orders_user`: `CREATE INDEX idx_orders_user ON public.orders USING btree (user_id)`
- `idx_orders_status`: `CREATE INDEX idx_orders_status ON public.orders USING btree (status)`
- `idx_orders_created`: `CREATE INDEX idx_orders_created ON public.orders USING btree (created_at DESC)`
- `idx_orders_user_created`: `CREATE INDEX idx_orders_user_created ON public.orders USING btree (user_id, created_at DESC)`
- `idx_orders_status_created`: `CREATE INDEX idx_orders_status_created ON public.orders USING btree (status, created_at DESC) WHERE (deleted_at IS NULL)`
- `idx_orders_order_number`: `CREATE INDEX idx_orders_order_number ON public.orders USING btree (order_number DESC)`

**المشغّلات:**
- `trg_audit_orders` — AFTER UPDATE → `EXECUTE FUNCTION audit_trigger_fn('order')`
- `trg_log_order_status` — AFTER INSERT → `EXECUTE FUNCTION log_order_status_change()`
- `trg_log_order_status` — AFTER UPDATE → `EXECUTE FUNCTION log_order_status_change()`
- `trg_notify_order_created` — AFTER INSERT → `EXECUTE FUNCTION notify_order_created()`
- `trg_notify_order_status` — AFTER UPDATE → `EXECUTE FUNCTION notify_order_status_change()`
- `trg_set_order_code` — BEFORE INSERT → `EXECUTE FUNCTION set_order_code()`
- `upd_orders` — BEFORE UPDATE → `EXECUTE FUNCTION update_updated_at()`

**السياسات:**
- `own orders rate` (UPDATE) للأدوار {authenticated}
- `orders read own or staff` (SELECT) للأدوار {authenticated}
- `orders staff update` (UPDATE) للأدوار {authenticated}
- `orders admin delete` (DELETE) للأدوار {authenticated}
- `own orders insert` (INSERT) للأدوار {authenticated}

### `ownership_changes`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `changed_at` | timestamp with time zone | NO | `now()` |
| `change_type` | text | NO | `—` |
| `from_owner` | text | YES | `—` |
| `to_owner` | text | YES | `—` |
| `note` | text | YES | `—` |
| `created_by` | uuid | YES | `—` |

**المفاتيح الأجنبية:**
- `created_by` → `auth.users.id` (ownership_changes_created_by_fkey)

**الفهارس:**
- `ownership_changes_pkey`: `CREATE UNIQUE INDEX ownership_changes_pkey ON public.ownership_changes USING btree (id)`
- `ownership_changes_changed_at_idx`: `CREATE INDEX ownership_changes_changed_at_idx ON public.ownership_changes USING btree (changed_at DESC)`

**السياسات:**
- `admins read ownership changes` (SELECT) للأدوار {authenticated}
- `admins write ownership changes` (ALL) للأدوار {authenticated}

### `password_reset_requests`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `phone` | text | NO | `—` |
| `status` | text | NO | `'pending'::text` |
| `handled_by` | uuid | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `handled_at` | timestamp with time zone | YES | `—` |

**المفاتيح الأجنبية:**
- `handled_by` → `auth.users.id` (password_reset_requests_handled_by_fkey)

**الفهارس:**
- `password_reset_requests_pkey`: `CREATE UNIQUE INDEX password_reset_requests_pkey ON public.password_reset_requests USING btree (id)`
- `idx_pwreq_status`: `CREATE INDEX idx_pwreq_status ON public.password_reset_requests USING btree (status, created_at DESC)`

**السياسات:**
- `resets staff read` (SELECT) للأدوار {authenticated}
- `resets admin update` (UPDATE) للأدوار {authenticated}
- `anyone can request reset` (INSERT) للأدوار {anon,authenticated}

### `product_prices`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `product_id` | uuid | NO | `—` |
| `tier` | USER-DEFINED | NO | `—` |
| `price` | numeric | NO | `0` |

**المفاتيح الأجنبية:**
- `product_id` → `products.id` (product_prices_product_id_fkey)

**الفهارس:**
- `product_prices_pkey`: `CREATE UNIQUE INDEX product_prices_pkey ON public.product_prices USING btree (id)`
- `product_prices_product_id_tier_key`: `CREATE UNIQUE INDEX product_prices_product_id_tier_key ON public.product_prices USING btree (product_id, tier)`
- `product_prices_product_tier_key`: `CREATE UNIQUE INDEX product_prices_product_tier_key ON public.product_prices USING btree (product_id, tier)`
- `idx_product_prices_product_tier`: `CREATE INDEX idx_product_prices_product_tier ON public.product_prices USING btree (product_id, tier)`

**المشغّلات:**
- `trg_audit_product_prices` — AFTER DELETE → `EXECUTE FUNCTION audit_trigger_fn('price')`
- `trg_audit_product_prices` — AFTER INSERT → `EXECUTE FUNCTION audit_trigger_fn('price')`
- `trg_audit_product_prices` — AFTER UPDATE → `EXECUTE FUNCTION audit_trigger_fn('price')`

**السياسات:**
- `prices manage` (ALL) للأدوار {authenticated}
- `user reads own tier price` (SELECT) للأدوار {authenticated}

### `products`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `name` | text | NO | `—` |
| `description` | text | YES | `—` |
| `image_url` | text | YES | `—` |
| `category_id` | uuid | YES | `—` |
| `stock` | integer | NO | `0` |
| `unit` | text | YES | `'قطعة'::text` |
| `is_active` | boolean | NO | `true` |
| `is_featured` | boolean | NO | `false` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `updated_at` | timestamp with time zone | NO | `now()` |
| `low_stock_threshold` | integer | NO | `5` |
| `barcode` | text | YES | `—` |
| `sku` | text | YES | `—` |
| `deleted_at` | timestamp with time zone | YES | `—` |
| `is_customer_visible` | boolean | NO | `true` |
| `stock_baseline` | integer | NO | `0` |

**المفاتيح الأجنبية:**
- `category_id` → `categories.id` (products_category_id_fkey)

**الفهارس:**
- `products_pkey`: `CREATE UNIQUE INDEX products_pkey ON public.products USING btree (id)`
- `products_sku_key`: `CREATE UNIQUE INDEX products_sku_key ON public.products USING btree (sku)`
- `idx_products_category`: `CREATE INDEX idx_products_category ON public.products USING btree (category_id) WHERE (deleted_at IS NULL)`
- `idx_products_active`: `CREATE INDEX idx_products_active ON public.products USING btree (is_active) WHERE (deleted_at IS NULL)`
- `idx_products_barcode`: `CREATE INDEX idx_products_barcode ON public.products USING btree (barcode)`
- `idx_products_sku`: `CREATE INDEX idx_products_sku ON public.products USING btree (sku)`
- `idx_products_search`: `CREATE INDEX idx_products_search ON public.products USING gin (to_tsvector('simple'::regconfig, ((((((COALESCE(name, ''::text) || ' '::text) || COALESCE(description, ''::text)) || ' '::text) || COALESCE(barcode, ''::text)) || ' '::text) || COALESCE(sku, ''::text))))`
- `products_customer_visible_idx`: `CREATE INDEX products_customer_visible_idx ON public.products USING btree (is_customer_visible) WHERE (is_customer_visible = true)`
- `idx_products_category_active`: `CREATE INDEX idx_products_category_active ON public.products USING btree (category_id) WHERE ((deleted_at IS NULL) AND (is_active = true))`
- `idx_products_active_featured`: `CREATE INDEX idx_products_active_featured ON public.products USING btree (is_featured) WHERE ((deleted_at IS NULL) AND (is_active = true))`
- `idx_products_updated_at`: `CREATE INDEX idx_products_updated_at ON public.products USING btree (updated_at DESC)`
- `idx_products_stock`: `CREATE INDEX idx_products_stock ON public.products USING btree (stock)`

**المشغّلات:**
- `products_stock_baseline` — BEFORE INSERT → `EXECUTE FUNCTION maintain_stock_baseline()`
- `products_stock_baseline` — BEFORE UPDATE → `EXECUTE FUNCTION maintain_stock_baseline()`
- `trg_audit_products` — AFTER DELETE → `EXECUTE FUNCTION audit_trigger_fn('product')`
- `trg_audit_products` — AFTER INSERT → `EXECUTE FUNCTION audit_trigger_fn('product')`
- `trg_audit_products` — AFTER UPDATE → `EXECUTE FUNCTION audit_trigger_fn('product')`
- `upd_products` — BEFORE UPDATE → `EXECUTE FUNCTION update_updated_at()`

**السياسات:**
- `catalog manage products` (INSERT) للأدوار {authenticated}
- `catalog update products` (UPDATE) للأدوار {authenticated}
- `catalog delete products` (DELETE) للأدوار {authenticated}
- `auth read products` (SELECT) للأدوار {authenticated}

### `profiles`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `—` |
| `full_name` | text | NO | `—` |
| `shop_name` | text | YES | `—` |
| `phone` | text | NO | `—` |
| `tier` | USER-DEFINED | NO | `'retail'::customer_tier` |
| `is_active` | boolean | NO | `true` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `updated_at` | timestamp with time zone | NO | `now()` |
| `is_approved` | boolean | NO | `true` |
| `archived_at` | timestamp with time zone | YES | `—` |

**المفاتيح الأجنبية:**
- `id` → `auth.users.id` (profiles_id_fkey)

**الفهارس:**
- `profiles_pkey`: `CREATE UNIQUE INDEX profiles_pkey ON public.profiles USING btree (id)`
- `profiles_phone_key`: `CREATE UNIQUE INDEX profiles_phone_key ON public.profiles USING btree (phone)`
- `idx_profiles_phone`: `CREATE INDEX idx_profiles_phone ON public.profiles USING btree (phone)`
- `idx_profiles_tier_active`: `CREATE INDEX idx_profiles_tier_active ON public.profiles USING btree (tier, is_active) WHERE (archived_at IS NULL)`

**المشغّلات:**
- `trg_audit_profile_sensitive` — AFTER UPDATE → `EXECUTE FUNCTION audit_profile_sensitive()`
- `trg_block_profile_delete` — BEFORE DELETE → `EXECUTE FUNCTION block_profile_delete()`
- `upd_profiles` — BEFORE UPDATE → `EXECUTE FUNCTION update_updated_at()`

**السياسات:**
- `profiles read own or staff` (SELECT) للأدوار {authenticated}
- `profiles delete blocked` (DELETE) للأدوار {authenticated}
- `profiles update self` (UPDATE) للأدوار {authenticated}
- `profiles update by manager` (UPDATE) للأدوار {authenticated}
- `own profile insert` (INSERT) للأدوار {authenticated}

### `stock_sync_snapshots`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `created_by` | uuid | YES | `—` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `rolled_back_at` | timestamp with time zone | YES | `—` |
| `rolled_back_by` | uuid | YES | `—` |
| `summary` | jsonb | NO | `'{}'::jsonb` |
| `changes` | jsonb | NO | `'[]'::jsonb` |

**المفاتيح الأجنبية:**
- `created_by` → `auth.users.id` (stock_sync_snapshots_created_by_fkey)
- `rolled_back_by` → `auth.users.id` (stock_sync_snapshots_rolled_back_by_fkey)

**الفهارس:**
- `stock_sync_snapshots_pkey`: `CREATE UNIQUE INDEX stock_sync_snapshots_pkey ON public.stock_sync_snapshots USING btree (id)`

**السياسات:**
- `admins_read_stock_sync_snapshots` (SELECT) للأدوار {authenticated}
- `admins_write_stock_sync_snapshots` (INSERT) للأدوار {authenticated}
- `admins_update_stock_sync_snapshots` (UPDATE) للأدوار {authenticated}

### `user_devices`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `user_id` | uuid | NO | `—` |
| `device_id` | text | NO | `—` |
| `device_label` | text | YES | `—` |
| `user_agent` | text | YES | `—` |
| `last_seen_at` | timestamp with time zone | NO | `now()` |
| `created_at` | timestamp with time zone | NO | `now()` |
| `updated_at` | timestamp with time zone | NO | `now()` |

**الفهارس:**
- `user_devices_pkey`: `CREATE UNIQUE INDEX user_devices_pkey ON public.user_devices USING btree (id)`
- `user_devices_user_id_key`: `CREATE UNIQUE INDEX user_devices_user_id_key ON public.user_devices USING btree (user_id)`

**المشغّلات:**
- `user_devices_updated_at` — BEFORE UPDATE → `EXECUTE FUNCTION update_updated_at()`

**السياسات:**
- `own device read` (SELECT) للأدوار {authenticated}
- `staff read devices` (SELECT) للأدوار {authenticated}
- `admin delete devices` (DELETE) للأدوار {authenticated}

### `user_roles`

- RLS: مفعّل | المفتاح الأساسي: id

| العمود | النوع | Nullable | Default |
| --- | --- | --- | --- |
| `id` | uuid | NO | `gen_random_uuid()` |
| `user_id` | uuid | NO | `—` |
| `role` | USER-DEFINED | NO | `—` |

**المفاتيح الأجنبية:**
- `user_id` → `auth.users.id` (user_roles_user_id_fkey)

**الفهارس:**
- `user_roles_pkey`: `CREATE UNIQUE INDEX user_roles_pkey ON public.user_roles USING btree (id)`
- `user_roles_user_id_role_key`: `CREATE UNIQUE INDEX user_roles_user_id_role_key ON public.user_roles USING btree (user_id, role)`
- `idx_user_roles_user`: `CREATE INDEX idx_user_roles_user ON public.user_roles USING btree (user_id)`

**المشغّلات:**
- `trg_audit_user_roles` — AFTER DELETE → `EXECUTE FUNCTION audit_trigger_fn('user_role')`
- `trg_audit_user_roles` — AFTER INSERT → `EXECUTE FUNCTION audit_trigger_fn('user_role')`
- `trg_audit_user_roles` — AFTER UPDATE → `EXECUTE FUNCTION audit_trigger_fn('user_role')`
- `trg_guard_system_admin` — BEFORE DELETE → `EXECUTE FUNCTION guard_system_admin_role()`
- `trg_guard_system_admin` — BEFORE INSERT → `EXECUTE FUNCTION guard_system_admin_role()`
- `trg_guard_system_admin` — BEFORE UPDATE → `EXECUTE FUNCTION guard_system_admin_role()`

**السياسات:**
- `user_roles admin manage` (ALL) للأدوار {authenticated}
- `read own roles` (SELECT) للأدوار {authenticated}

## Views

- `ai_stock_latest_by_sku`

## الدوال و RPC (45)

| الدالة | المعاملات | النتيجة | SECURITY DEFINER | نوع |
| --- | --- | --- | --- | --- |
| `ai_cashiers_summary` | `—` | `TABLE(cashier_code text, cashier_name text, cashier_type text, balance numeric, sent numeric, received numeric, pending numeric, variance numeric, last_movement date)` | نعم | RPC/Helper |
| `ai_customer_receivables_aging` | `—` | `TABLE(bucket text, days_range text, total_amount numeric, invoice_count integer)` | نعم | RPC/Helper |
| `ai_inventory_turnover` | `_months integer` | `TABLE(sku text, name text, current_qty numeric, avg_daily_sales numeric, turnover_days numeric, unit_cost numeric, frozen_capital numeric, velocity_class text)` | نعم | RPC/Helper |
| `ai_liquidity_kpis` | `—` | `TABLE(cash_on_hand numeric, pending_incoming numeric, variance_total numeric, obligations_7d numeric, obligations_30d numeric, overdue_obligations numeric, frozen_capital numeric, stagnant_capital numeric, net_position_30d numeric, receivables_total numeric, overdue_receivables numeric, receivables_30d numeric)` | نعم | RPC/Helper |
| `ai_low_stock` | `_days_cover integer` | `TABLE(sku text, current_qty numeric, avg_daily numeric, days_left numeric)` | نعم | RPC/Helper |
| `ai_sales_summary` | `_months integer` | `TABLE(sku text, total_qty numeric, total_revenue numeric, days_active integer, avg_daily numeric)` | نعم | RPC/Helper |
| `ai_upcoming_obligations` | `—` | `TABLE(bucket text, days_range text, total_amount numeric, invoice_count integer)` | نعم | RPC/Helper |
| `apply_ai_stock_sync` | `—` | `TABLE(snapshot_id uuid, updated integer, unchanged integer, unmatched integer, ambiguous integer, matched integer, changes jsonb)` | نعم | RPC/Helper |
| `archive_user` | `_user_id uuid, _reason text` | `void` | نعم | RPC/Helper |
| `audit_profile_sensitive` | `—` | `trigger` | نعم | Trigger |
| `audit_trigger_fn` | `—` | `trigger` | نعم | Trigger |
| `block_profile_delete` | `—` | `trigger` | نعم | Trigger |
| `can_edit_prices` | `_user_id uuid` | `boolean` | نعم | RPC/Helper |
| `can_edit_stock` | `_user_id uuid` | `boolean` | نعم | RPC/Helper |
| `can_import` | `_uid uuid, _table text` | `boolean` | نعم | RPC/Helper |
| `can_manage_catalog` | `_uid uuid` | `boolean` | نعم | RPC/Helper |
| `can_manage_customers` | `_uid uuid` | `boolean` | نعم | RPC/Helper |
| `can_manage_orders` | `_uid uuid` | `boolean` | نعم | RPC/Helper |
| `create_order` | `_items jsonb, _notes text` | `TABLE(order_id uuid, order_code text)` | نعم | RPC/Helper |
| `current_user_tier` | `—` | `customer_tier` | نعم | RPC/Helper |
| `decide_device_request` | `_request_id uuid, _approve boolean, _reason text` | `text` | نعم | RPC/Helper |
| `guard_system_admin_role` | `—` | `trigger` | نعم | Trigger |
| `handle_new_user` | `—` | `trigger` | نعم | Trigger |
| `has_role` | `_user_id uuid, _role app_role` | `boolean` | نعم | RPC/Helper |
| `heal_missing_profiles` | `—` | `TABLE(healed_count integer)` | نعم | RPC/Helper |
| `import_acquire_lock` | `_table text, _job uuid` | `boolean` | نعم | RPC/Helper |
| `import_job_finalize` | `_job uuid, _status text, _stats jsonb` | `void` | نعم | RPC/Helper |
| `import_release_lock` | `_table text, _job uuid` | `void` | نعم | RPC/Helper |
| `import_upsert_chunk` | `_table text, _rows jsonb, _on_conflict text` | `jsonb` | نعم | RPC/Helper |
| `is_admin_any` | `_uid uuid` | `boolean` | نعم | RPC/Helper |
| `is_staff` | `_user_id uuid` | `boolean` | نعم | RPC/Helper |
| `is_system_admin` | `_user_id uuid` | `boolean` | نعم | RPC/Helper |
| `log_order_status_change` | `—` | `trigger` | نعم | Trigger |
| `maintain_stock_baseline` | `—` | `trigger` | لا | Trigger |
| `notify_order_created` | `—` | `trigger` | نعم | Trigger |
| `notify_order_status_change` | `—` | `trigger` | نعم | Trigger |
| `preview_ai_stock_sync` | `—` | `TABLE(ai_skus integer, matched integer, will_update integer, unchanged integer, unmatched integer, ambiguous integer, sample_unmatched jsonb, sample_ambiguous jsonb, sample_changes jsonb)` | نعم | RPC/Helper |
| `register_device` | `_device_id text, _device_label text, _user_agent text` | `text` | نعم | RPC/Helper |
| `restore_user` | `_user_id uuid` | `void` | نعم | RPC/Helper |
| `rollback_ai_stock_sync` | `_snapshot_id uuid` | `TABLE(restored integer)` | نعم | RPC/Helper |
| `search_products` | `_q text` | `SETOF products` | نعم | RPC/Helper |
| `set_order_code` | `—` | `trigger` | لا | Trigger |
| `system_health_check` | `—` | `TABLE(check_name text, status text, details text)` | نعم | RPC/Helper |
| `unbind_user_device` | `_user_id uuid` | `void` | نعم | RPC/Helper |
| `update_updated_at` | `—` | `trigger` | لا | Trigger |

## مخطط العلاقات (Mermaid)

انظر الملف [`database-schema.mmd`](./database-schema.mmd). مقتطف العلاقات:

```mermaid
graph LR
  profiles --> auth_users
  user_roles --> auth_users
  products --> categories
  product_prices --> products
  orders --> auth_users
  order_items --> orders
  order_items --> products
  audit_logs --> auth_users
  notifications --> auth_users
  order_status_history --> orders
  order_status_history --> auth_users
  login_history --> auth_users
  offer_items --> products
  notifications --> orders
  password_reset_requests --> auth_users
  ai_stock_movements_snapshot --> ai_sync_batches
  ai_purchases_snapshot --> ai_sync_batches
  orders --> profiles
  categories --> categories
  ai_sync_batches --> auth_users
  ai_products_snapshot --> ai_sync_batches
  ai_stock_snapshot --> ai_sync_batches
  ai_sales_snapshot --> ai_sync_batches
  ai_customers_snapshot --> ai_sync_batches
  ai_tasks --> auth_users
  ai_assistant_messages --> auth_users
  dev_ai_conversations --> auth_users
  dev_ai_messages --> dev_ai_conversations
  dev_ai_patches --> dev_ai_conversations
  dev_ai_patches --> auth_users
  dev_ai_settings --> auth_users
  dev_ai_audit --> auth_users
  import_jobs --> auth_users
  import_job_rows --> import_jobs
  import_locks --> import_jobs
  import_snapshots --> import_jobs
  stock_sync_snapshots --> auth_users
  ownership_changes --> auth_users
```
