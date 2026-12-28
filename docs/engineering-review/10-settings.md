# 10 — الإعدادات

> 2026-08-01 23:33 UTC

## صفحات الإعدادات

- **الإعدادات** — `/admin/settings` — إعدادات المتجر والعملة والواتساب والملكية والاشتراك (صلاحية `settings.manage`)
- **إعدادات مظهر التطبيق** — `/admin/appearance` — قوالب الألوان والهوية البصرية (صلاحية `appearance.manage`)
- **معمارية النظام** — `/admin/architecture` — توثيق تلقائي لهيكل النظام: الوحدات، الصفحات، الصلاحيات، الأدوار، الجداول والتكاملات (صلاحية `settings.manage`)

## جدول `admin_settings` — الخيارات والقيم الافتراضية

| المفتاح | النوع | القيمة الافتراضية |
| --- | --- | --- |
| `id` | integer | `1` |
| `whatsapp_number` | text | `''::text` |
| `store_name` | text | `'محلات العامري'::text` |
| `currency_code` | text | `'SAR'::text` |
| `currency_symbol` | text | `'ر.س'::text` |
| `currency_decimals` | integer | `2` |
| `daily_offer` | text | `—` |
| `visibility_use_min_stock` | boolean | `false` |
| `visibility_min_stock` | integer | `0` |
| `visibility_use_whitelist` | boolean | `false` |
| `low_stock_mode` | text | `'percent'::text` |
| `low_stock_percent` | integer | `10` |
| `low_stock_fixed` | integer | `5` |
| `theme_preset` | text | `'current'::text` |
| `theme_custom` | jsonb | `—` |
| `subscription_owner_name` | text | `—` |
| `subscription_owner_email` | text | `—` |
| `workspace_name` | text | `—` |
| `subscription_plan` | text | `—` |

## إعدادات أخرى مخزّنة خارج `admin_settings`

- `dev_ai_settings`: `id` (افتراضي `1`), `github_owner` (افتراضي `—`), `github_repo` (افتراضي `—`), `github_default_branch` (افتراضي `'main'::text`), `auto_run_tests` (افتراضي `true`), `require_approval` (افتراضي `true`), `updated_by` (افتراضي `—`), `updated_at` (افتراضي `now()`)
- `onyx_config`: `id`, `enabled`, `api_key_hash`, `last_rotated_at`, `notes`, `created_at`, `updated_at`
- إعدادات محلية (localStorage): مهلة الخمول (`src/lib/session-timeout.ts`)، تنبيهات الصوت/سطح المكتب (`src/lib/admin-alerts.ts`)، تذكير تثبيت PWA (`src/components/InstallPrompt.tsx`)، السلة (`src/hooks/use-cart.tsx`)، وضع Demo (`sessionStorage`).
- قوالب الثيم المعرّفة في الكود: `src/lib/theme.ts`.
