# المرحلة الثالثة — إعادة بناء نظام الصلاحيات (RBAC Overhaul)

**الحالة:** منفّذة بالكامل ✅
**النطاق:** توحيد الصلاحيات في سجل مركزي واحد، وتحويل الفحص من "أدوار" إلى "صلاحيات دقيقة لكل عملية"، وتطبيقها على ثلاث طبقات: قاعدة البيانات، طبقة الخادم، وواجهة الإدارة.

---

## 1) المصدر الواحد للحقيقة

`src/lib/registry/permissions.ts`

- **66 صلاحية دقيقة** بصيغة `resource.action` (مثل `products.create`, `orders.approve`, `prices.edit`, `devai.propose`, `onyx.rotate`).
- **7 أدوار**: `system_admin`, `admin`, `manager`, `warehouse`, `accountant`, `customer_manager`, `customer`.
- **مصفوفة الأدوار/الصلاحيات** = 192 إسناد.
- `PERMISSION_ENFORCEMENT`: خريطة توثّق أين تُفرض كل صلاحية على الخادم (دالة/سياسة).
- `permissionsForRoles()`: تجميع صلاحيات المستخدم من كل أدواره.

دور العميل `customer` لا يملك أي صلاحية إدارية (0 صلاحية).

## 2) طبقة قاعدة البيانات

| الكائن | الوظيفة |
|---|---|
| `permission_registry` | مرآة لكل الصلاحيات ووصفها (66 صفًا) |
| `role_permissions` | مصفوفة الإسناد (192 صفًا) |
| `has_permission(uid, perm)` | فحص صلاحية — `SECURITY DEFINER` + `search_path` مثبّت |
| `my_permissions()` | صلاحيات المستخدم الحالي (لتغذية الواجهة) |
| `require_permission(perm)` | يرفع استثناء `forbidden` عند غياب الصلاحية |

كل الدوال `STABLE/SECURITY DEFINER` مع `set search_path = public, pg_temp`، وتقرأ من `user_roles` فقط (لا تخزين أدوار داخل `profiles` — منعًا لتصعيد الامتيازات).

## 3) طبقة الخادم (Server Functions)

حارس موحّد: `src/lib/rbac-guard.ts` → `requirePermission(context, permission, opName)`
يستدعي `require_permission` في قاعدة البيانات ويسجّل المحاولات المرفوضة في `audit_logs`.

الملفات التي جرى تحويلها من فحص `isAdmin` العام إلى صلاحيات دقيقة:

- `src/lib/dev-ai.functions.ts` — 13 دالة (`devai.view` / `devai.propose` / `devai.approve` / `devai.settings.manage`)
- `src/lib/onyx-admin.functions.ts` — `onyx.manage`, `onyx.rotate`
- `src/lib/admin-create-customer.functions.ts` — `customers.create`
- `src/lib/ai-assistant.functions.ts` — `ai.assistant.use`
- `src/lib/liquidity.functions.ts` — `ai.view`

## 4) طبقة الواجهة (UX only)

- `src/hooks/use-permissions.tsx` — `can()`, `canAny()`, `canAction(pageId, action)`.
- `src/components/admin/PermissionGuard.tsx` — حارس صفحات موحّد يعرض رسالة منع واضحة بدل شاشة بيضاء.
- إزالة فحوص الأدوار المتناثرة واستبدالها بالسجل المركزي في:
  `admin.ai.tsx` (`ai.view`)، `admin.dev-ai.tsx` (`devai.view`)،
  `admin.devices.tsx` (`devices.manage`)، `admin.users.tsx` (`users.manage` / `users.roles.manage`).
- القائمة الجانبية تُبنى ديناميكيًا من السجل، فلا تظهر صفحة لا يملك المستخدم صلاحيتها.

> الواجهة طبقة تجربة استخدام فقط؛ المنع الفعلي في RLS ودوال الخادم.

## 5) التحقق

- **اختبارات آلية:** `src/lib/__tests__/rbac.registry.test.ts` (9 اختبارات) — لا صفحة بلا صلاحية، لا صلاحية يتيمة، الأدوار السبعة ثابتة، العميل بلا صلاحيات، الأدوار التشغيلية لا تتوسع (المخزن لا يعدّل الأسعار، المحاسب لا يعدّل المنتجات…)، وكل عملية حساسة موثقة بآلية فرض خادمية.
- **تطابق الكود مع قاعدة البيانات:** مقارنة `role_permissions` مع المصفوفة في الكود → **192/192 مطابقة، صفر فروقات**.
- إجمالي الاختبارات في المشروع: 21 ناجحة.

## 6) الأثر التشغيلي

- تعديل صلاحية = تعديل ملف واحد + مزامنة الجدول، بدل تتبّع شروط متناثرة.
- كل محاولة وصول مرفوضة تُسجَّل، ما يجعل مراجعة الأمان قابلة للتدقيق.
- لا تغيير في تجربة العميل النهائي؛ التغيير كله داخل نطاق الإدارة.
