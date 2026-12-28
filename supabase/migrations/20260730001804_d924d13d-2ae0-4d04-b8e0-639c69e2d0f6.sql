-- Products
CREATE INDEX IF NOT EXISTS idx_products_category_active ON public.products (category_id) WHERE deleted_at IS NULL AND is_active = true;
CREATE INDEX IF NOT EXISTS idx_products_active_featured ON public.products (is_featured) WHERE deleted_at IS NULL AND is_active = true;
CREATE INDEX IF NOT EXISTS idx_products_updated_at ON public.products (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON public.products (barcode) WHERE barcode IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_products_sku ON public.products (sku) WHERE sku IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_products_stock ON public.products (stock);

-- Categories
CREATE INDEX IF NOT EXISTS idx_categories_parent_sort ON public.categories (parent_id, sort_order);

-- Prices
CREATE INDEX IF NOT EXISTS idx_product_prices_product_tier ON public.product_prices (product_id, tier);

-- Orders
CREATE INDEX IF NOT EXISTS idx_orders_user_created ON public.orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON public.orders (status, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_orders_order_number ON public.orders (order_number DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product ON public.order_items (product_id);
CREATE INDEX IF NOT EXISTS idx_order_status_history_order ON public.order_status_history (order_id, created_at DESC);

-- Profiles / roles
CREATE INDEX IF NOT EXISTS idx_profiles_phone ON public.profiles (phone);
CREATE INDEX IF NOT EXISTS idx_profiles_tier_active ON public.profiles (tier, is_active) WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_user_roles_user ON public.user_roles (user_id);

-- Notifications
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON public.notifications (user_id) WHERE read_at IS NULL;

-- Offers
CREATE INDEX IF NOT EXISTS idx_offer_items_sort ON public.offer_items (sort_order);

-- Logs
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs (entity, entity_id);
CREATE INDEX IF NOT EXISTS idx_error_logs_created ON public.error_logs (created_at DESC) WHERE resolved = false;
CREATE INDEX IF NOT EXISTS idx_login_history_user ON public.login_history (user_id, created_at DESC);

-- Import engine
CREATE INDEX IF NOT EXISTS idx_import_jobs_created ON public.import_jobs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_import_job_rows_job ON public.import_job_rows (job_id, row_index);

-- AI snapshots
CREATE INDEX IF NOT EXISTS idx_ai_stock_sku ON public.ai_stock_snapshot (sku);
CREATE INDEX IF NOT EXISTS idx_ai_stock_batch ON public.ai_stock_snapshot (batch_id);
CREATE INDEX IF NOT EXISTS idx_ai_sales_sku_date ON public.ai_sales_snapshot (sku, sale_date DESC);
CREATE INDEX IF NOT EXISTS idx_ai_purchases_sku_date ON public.ai_purchases_snapshot (sku, purchase_date DESC);
CREATE INDEX IF NOT EXISTS idx_ai_movements_sku_date ON public.ai_stock_movements_snapshot (sku, movement_date DESC);
CREATE INDEX IF NOT EXISTS idx_ai_products_sku ON public.ai_products_snapshot (sku);
CREATE INDEX IF NOT EXISTS idx_ai_recv_due ON public.ai_customer_receivables_snapshot (due_date);
CREATE INDEX IF NOT EXISTS idx_ai_oblig_due ON public.ai_supplier_obligations_snapshot (due_date);
CREATE INDEX IF NOT EXISTS idx_ai_cashiers_date ON public.ai_cashiers_snapshot (movement_date DESC);
CREATE INDEX IF NOT EXISTS idx_ai_alerts_open ON public.ai_alerts (created_at DESC) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_ai_tasks_status ON public.ai_tasks (status, due_date);

ANALYZE public.products;
ANALYZE public.orders;
ANALYZE public.order_items;