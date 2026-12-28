# Data Boundaries — حدود البيانات بين المنتجين (Program 2)

قاعدة البيانات واحدة في هذه المرحلة، لذلك تُفرض الحدود **منطقيًا وتوثيقيًا**:
لا يقرأ أي منتج جداول المنتج الآخر مباشرة، والتواصل يمر عبر عقود API الثلاثة (`docs/api-contracts.md`).

## 1) نطاق Al-Amri Orders (ملكية البيانات)

`products`, `categories`, `product_prices`, `offers`, `orders`, `order_items`,
`order_status_history`, `customers`, `customer_devices`, `carts`, `notifications`,
`import_jobs` (الأصناف/الأسعار), `order_outbox`.

## 2) نطاق Smart Merchant Assistant (ملكية البيانات)

`ai_*` (insights, alerts, tasks, models, prompts, audit, stock_snapshot, movements),
`onyx_config`, `onyx_sync_runs`, `dev_ai_patches`, `dev_ai_settings`,
`platform_templates` (قوالب الذكاء/مركز البيانات).

## 3) نطاق Shared Core (مشترك بحكم التصميم)

`profiles`, `user_roles`, `role_permissions`, `permissions`, `invites`,
`audit_logs`, `error_logs`, `system_config`, `owner_bootstrap_state`, `login_history`.

## 4) قواعد الوصول

| القاعدة | الحالة |
|---|---|
| لا يستعلم منتج عن جداول ملكيّة المنتج الآخر | مفروضة بالمراجعة + DAL منفصل (`catalog/orders/customers` مقابل `ai`) |
| كل وصول يمر عبر DAL في `src/lib/data/*` | نعم للشاشات المهاجَرة؛ الشاشات القديمة دين فني معروف |
| التواصل بين المنتجين | عقود `operational-feed`, `stock-advice`, `recommendations` فقط |
| RLS | مفعّلة 100% على الجداول، وصلاحيات RBAC مقسّمة بالنطاق |

## 5) خطوة الفصل الفيزيائي للبيانات (خارج نطاق Program 2)

الفصل الكامل يتطلب مخططين (schema) أو مشروعي قاعدة بيانات، مع نسخ العقود إلى تكامل شبكي.
لم يُنفَّذ الآن لتفادي كسر التشغيل الحالي؛ الحدود أعلاه هي العقد المعتمد حتى ذلك الحين.
