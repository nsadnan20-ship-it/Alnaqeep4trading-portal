# 06 — الواجهات البرمجية (APIs)

> 21 دالة خادم (TanStack `createServerFn`) + 1 مسار HTTP عام — 2026-08-01 23:33 UTC

## مسارات HTTP

### `POST /api/public/onyx/ingest`

- **الملف:** `src/routes/api/public/onyx.ingest.ts`
- **المصادقة:** ترويسة `x-api-key` تُطابق البصمة المخزنة في `onyx_config`
- **التفويض:** عام (public prefix) — التحقق داخل المعالج
- **الطلب:** JSON يحتوي `dataset` وصفوف البيانات
- **الاستجابة:** JSON بحالة العملية وعدد الصفوف
- **التحقق:** فحص المفتاح ونوع البيانات قبل الكتابة
- **الأخطاء:** 401 عند مفتاح غير صالح، 400 عند بيانات غير صحيحة، تسجيل في `onyx_sync_log`

## دوال الخادم (Server Functions)

| الدالة | الطريقة | الملف | مصادقة | التحقق | تُستدعى من |
| --- | --- | --- | --- | --- | --- |
| `bootstrapFirstAdmin` | POST | `src/lib/admin-bootstrap.functions.ts` | requireSupabaseAuth | none | `src/routes/bootstrap-admin.tsx` |
| `adminCreateCustomer` | POST | `src/lib/admin-create-customer.functions.ts` | requireSupabaseAuth | zod | `src/routes/admin.customers.tsx` |
| `askAiAssistant` | POST | `src/lib/ai-assistant.functions.ts` | requireSupabaseAuth | zod | `src/routes/admin.ai.assistant.tsx` |
| `createOwnerAdmin` | POST | `src/lib/create-owner-admin.functions.ts` | بدون middleware | none | `src/routes/setup-owner.tsx` |
| `listDevAiConversations` | GET | `src/lib/dev-ai.functions.ts` | requireSupabaseAuth | zod | `src/routes/admin.dev-ai.audit.tsx`, `src/routes/admin.dev-ai.index.tsx`, `src/routes/admin.dev-ai.patches.tsx`, `src/routes/admin.dev-ai.settings.tsx` |
| `getDevAiConversation` | POST | `src/lib/dev-ai.functions.ts` | requireSupabaseAuth | zod | `src/routes/admin.dev-ai.audit.tsx`, `src/routes/admin.dev-ai.index.tsx`, `src/routes/admin.dev-ai.patches.tsx`, `src/routes/admin.dev-ai.settings.tsx` |
| `createDevAiConversation` | POST | `src/lib/dev-ai.functions.ts` | requireSupabaseAuth | zod | `src/routes/admin.dev-ai.audit.tsx`, `src/routes/admin.dev-ai.index.tsx`, `src/routes/admin.dev-ai.patches.tsx`, `src/routes/admin.dev-ai.settings.tsx` |
| `deleteDevAiConversation` | POST | `src/lib/dev-ai.functions.ts` | requireSupabaseAuth | zod | `src/routes/admin.dev-ai.audit.tsx`, `src/routes/admin.dev-ai.index.tsx`, `src/routes/admin.dev-ai.patches.tsx`, `src/routes/admin.dev-ai.settings.tsx` |
| `chatDevAi` | POST | `src/lib/dev-ai.functions.ts` | requireSupabaseAuth | zod | `src/routes/admin.dev-ai.audit.tsx`, `src/routes/admin.dev-ai.index.tsx`, `src/routes/admin.dev-ai.patches.tsx`, `src/routes/admin.dev-ai.settings.tsx` |
| `listDevAiPatches` | GET | `src/lib/dev-ai.functions.ts` | requireSupabaseAuth | zod | `src/routes/admin.dev-ai.audit.tsx`, `src/routes/admin.dev-ai.index.tsx`, `src/routes/admin.dev-ai.patches.tsx`, `src/routes/admin.dev-ai.settings.tsx` |
| `proposeDevAiPatch` | POST | `src/lib/dev-ai.functions.ts` | requireSupabaseAuth | zod | `src/routes/admin.dev-ai.audit.tsx`, `src/routes/admin.dev-ai.index.tsx`, `src/routes/admin.dev-ai.patches.tsx`, `src/routes/admin.dev-ai.settings.tsx` |
| `decideDevAiPatch` | POST | `src/lib/dev-ai.functions.ts` | requireSupabaseAuth | zod | `src/routes/admin.dev-ai.audit.tsx`, `src/routes/admin.dev-ai.index.tsx`, `src/routes/admin.dev-ai.patches.tsx`, `src/routes/admin.dev-ai.settings.tsx` |
| `runDevAiPreflight` | POST | `src/lib/dev-ai.functions.ts` | requireSupabaseAuth | zod | `src/routes/admin.dev-ai.audit.tsx`, `src/routes/admin.dev-ai.index.tsx`, `src/routes/admin.dev-ai.patches.tsx`, `src/routes/admin.dev-ai.settings.tsx` |
| `createDevAiPullRequest` | POST | `src/lib/dev-ai.functions.ts` | requireSupabaseAuth | zod | `src/routes/admin.dev-ai.audit.tsx`, `src/routes/admin.dev-ai.index.tsx`, `src/routes/admin.dev-ai.patches.tsx`, `src/routes/admin.dev-ai.settings.tsx` |
| `getDevAiSettings` | GET | `src/lib/dev-ai.functions.ts` | requireSupabaseAuth | zod | `src/routes/admin.dev-ai.audit.tsx`, `src/routes/admin.dev-ai.index.tsx`, `src/routes/admin.dev-ai.patches.tsx`, `src/routes/admin.dev-ai.settings.tsx` |
| `saveDevAiSettings` | POST | `src/lib/dev-ai.functions.ts` | requireSupabaseAuth | zod | `src/routes/admin.dev-ai.audit.tsx`, `src/routes/admin.dev-ai.index.tsx`, `src/routes/admin.dev-ai.patches.tsx`, `src/routes/admin.dev-ai.settings.tsx` |
| `listDevAiAudit` | GET | `src/lib/dev-ai.functions.ts` | requireSupabaseAuth | none | `src/routes/admin.dev-ai.audit.tsx`, `src/routes/admin.dev-ai.index.tsx`, `src/routes/admin.dev-ai.patches.tsx`, `src/routes/admin.dev-ai.settings.tsx` |
| `generateDailyLiquidityDecisions` | POST | `src/lib/liquidity.functions.ts` | requireSupabaseAuth | none | `src/components/LiquidityCommandCenter.tsx` |
| `getLatestLiquidityDecisions` | GET | `src/lib/liquidity.functions.ts` | requireSupabaseAuth | none | `src/components/LiquidityCommandCenter.tsx` |
| `toggleOnyxEnabled` | POST | `src/lib/onyx-admin.functions.ts` | requireSupabaseAuth | zod | `src/routes/admin.onyx.tsx` |
| `rotateOnyxApiKey` | POST | `src/lib/onyx-admin.functions.ts` | requireSupabaseAuth | none | `src/routes/admin.onyx.tsx` |

## ملاحظات عامة

- المصادقة على العميل تُرفق عبر `functionMiddleware` في `src/start.ts`.
- الوصول إلى البيانات من المتصفح يتم مباشرة عبر Supabase JS مع تطبيق RLS (ليس عبر REST مخصص).
- التحقق من المدخلات يستخدم `zod` في `inputValidator` حيث توجد.
- معالجة الأخطاء: رمي استثناء من المعالج + `toast` في الواجهة + تسجيل في `error_logs`.
