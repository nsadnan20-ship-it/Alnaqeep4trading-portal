# Shared Core Library — النواة المشتركة

نقطة الدخول: `@/core` (المصدر: `src/core/`).

## المبدأ

كل منطق مشترك بين «Al-Amri Orders» و«Smart Merchant Assistant» يعيش هنا مرة واحدة فقط.
يُمنع تكرار أي من هذه المكونات داخل أي منتج، ويُمنع أن تعتمد النواة على كود أي منتج (مفروض باختبار آلي في `src/lib/__tests__/program1.product-split.test.ts`).

## المحتوى

| الوحدة | الملف | تشمل |
|---|---|---|
| Authentication + RBAC | `src/core/auth.ts` | `AuthProvider`, `useAuth`, `usePermissions`, `requirePermission`, `requireAnyPermission` |
| Registry | `src/core/registry.ts` | المنتجات، الوحدات، الصفحات، الصلاحيات، التوثيق |
| DAL + API | `src/core/data.ts` | مستودعات `src/lib/data/*`، طبقة HTTP الموحدة، مفاتيح الاستعلام والـ Cache |
| Security / Audit / Errors | `src/core/security.ts` | `inspectFile`, `logAudit`, `logError`, `AppError`, `scrubSecrets`, `csv-safe` |
| Theme / Components / Utils | `src/core/ui.ts` | الثيم، التنسيق، `cn`, `Can`, `SmartImage`, `PermissionGuard`, البحث الإداري |
| API Contracts | `src/core/contracts.ts` | عقود التواصل بين المنتجين |

## قواعد الاستخدام

```ts
import { useAuth, PAGES, productsRepo, logAudit, cn } from "@/core";
```

- ممنوع استيراد تنفيذ داخلي لمنتج من منتج آخر.
- أي إضافة مشتركة جديدة تُصدَّر من `@/core` أولًا.
- تغيير كاسر في النواة يتطلب رفع إصدار النواة وتحديث وثائق المنتجين.

**إصدار النواة:** 1.0.0
