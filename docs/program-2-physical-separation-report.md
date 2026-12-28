# Program 2 — Physical Product Separation · تقرير الإغلاق

**التاريخ:** 2026-08-03 · **الأساس:** `docs/program-1-product-separation-report.md`

---

## 1. مصفوفة الإغلاق

| البند | Orders | Assistant |
|---|---|---|
| Repository مستقل | ❌ (مستودع واحد — انظر §5) | ❌ |
| Config مستقل | ✅ `apps/orders/*` | ✅ `apps/assistant/*` |
| Routes مستقلة | ✅ استبعاد وقت البناء | ✅ استبعاد وقت البناء |
| Build مستقل | ✅ | ✅ |
| Deployment مستقل | ⚠️ أرتيفاكت مستقل جاهز؛ هدف نشر واحد حاليًا | ⚠️ نفس الحالة |
| Shared Core معزول | ✅ `@/core` | ✅ |
| Data Boundaries موثقة | ✅ `docs/data-boundaries.md` | ✅ |
| API Contracts فقط بين المنتجين | ✅ 3 عقود v1 | ✅ |
| يمكن تشغيله منفردًا | ✅ `bun run dev:orders` | ✅ `bun run dev:assistant` |
| يمكن نشره منفردًا | ⚠️ يحتاج مشروع نشر/دومين منفصل | ⚠️ |
| يمكن تسليمه وبيعه منفردًا | ✅ حزمة + وثائق + ترقيم مستقل | ✅ |

---

## 2. ما نُفِّذ فعليًا في هذا البرنامج

1. **فصل المسارات وقت البناء (إلغاء الفلترة وقت التشغيل كآلية عزل):**
   `build/product-routes.ts` يحدد نمط الاستبعاد، ويُمرَّر إلى مولّد المسارات عبر
   `routeFileIgnorePattern`. النتيجة المُتحقَّق منها:
   - بناء `orders`: صفر مراجع لمسارات `admin.ai.* / admin.dev-ai.* / admin.data-center / admin.onyx` في شجرة المسارات.
   - بناء `assistant`: صفر مراجع لمسارات `_shop.* / join.$tier / admin.catalog|orders|order.$id|customers|devices`.
   - وضع `suite` (بدون `VITE_PRODUCT`) يبقى كما هو للتوافق الخلفي.
2. **ملفات إعداد مستقلة لكل منتج:**
   `apps/orders/{package.json, vite.config.ts, tsconfig.json, .env.example}`
   و`apps/assistant/{...}` بنفس البنية.
3. **حدود البيانات:** `docs/data-boundaries.md` — ملكية الجداول لكل منتج، الجداول المشتركة، وقواعد الوصول.
4. **اختبارات إنفاذ:** `src/lib/__tests__/program2.physical-split.test.ts` (5 اختبارات) — **89/89 اختبارًا ناجحًا**.
5. **تحقق البناء:** `VITE_PRODUCT=orders` ✅ · `VITE_PRODUCT=assistant` ✅ · `suite` ✅.

---

## 3. مسارات الملفات

| الغرض | Orders | Assistant |
|---|---|---|
| الحزمة | `apps/orders/package.json` | `apps/assistant/package.json` |
| البناء | `apps/orders/vite.config.ts` | `apps/assistant/vite.config.ts` |
| الأنواع | `apps/orders/tsconfig.json` | `apps/assistant/tsconfig.json` |
| البيئة | `apps/orders/.env.example` | `apps/assistant/.env.example` |
| حدود المسارات | `build/product-routes.ts` (مشترك، مقصود) | نفسه |
| الوثائق | `docs/products/al-amri-orders/README.md` | `docs/products/smart-merchant-assistant/README.md` |

أوامر التشغيل السريعة من الجذر: `bun run dev:orders` / `bun run build:orders` /
`bun run dev:assistant` / `bun run build:assistant`.

---

## 4. عقود API (بلا تغيير — v1)

`operational-feed` (Orders→Assistant) · `stock-advice` (Assistant→Orders) ·
`recommendations` (Assistant→Orders). المصدر: `src/core/contracts.ts` · التوثيق: `docs/api-contracts.md`.

---

## 5. ما لا يمكن تنفيذه من داخل هذا المشروع (وبيانه بصراحة)

البنود التالية تقع **خارج حدود المشروع الواحد** في بيئة منصة التطوير، ولا يمكن لأي كود داخل المشروع تنفيذها:

| البند | لماذا | الإجراء المطلوب منكم |
|---|---|---|
| مستودعان منفصلان مع الحفاظ على التاريخ | مشروع منصة التطوير واحد = مستودع Git واحد | Remix للمشروع مرتين (`al-amri-orders`, `smart-merchant-assistant`) ثم ربط كل نسخة بمستودع GitHub خاص؛ التاريخ محفوظ في المستودع الأصلي وفي كل نسخة |
| Pipeline ودومين لكل منتج | النشر مربوط بالمشروع | بعد الـRemix: نشر كل مشروع وربط دومين مستقل من إعدادات المشروع |
| فصل قاعدة البيانات | مشروع Cloud واحد لكل مشروع | كل نسخة بعد الـRemix تحصل على قاعدة بياناتها؛ حتى ذلك الحين تُطبَّق حدود `docs/data-boundaries.md` |
| فصل التبعيات (`node_modules`) | حزمة واحدة على مستوى المستودع | يتحقق تلقائيًا بعد فصل المستودعين بحذف تبعيات المنتج الآخر |

**بعد الـRemix**، كل نسخة تحذف مجلد `apps/` الخاص بالمنتج الآخر ومسارات نطاقه، ويصبح `VITE_PRODUCT` ثابتًا في `.env` — عندها تتحول كل خانات ⚠️/❌ أعلاه إلى ✅.

---

## 6. القرار

الفصل التقني داخل المستودع **مكتمل**: إعداد مستقل، شجرة مسارات مستقلة، بناء مستقل مُتحقَّق منه،
نواة مشتركة معزولة، حدود بيانات موثقة، وتواصل عبر عقود فقط.
الاستقلال **التشغيلي/النشري الكامل** يتطلب خطوة إدارية واحدة متبقية خارج الكود: **Remix + مستودع ودومين لكل منتج**.
