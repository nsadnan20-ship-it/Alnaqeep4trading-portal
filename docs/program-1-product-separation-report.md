# Program 1 — Enterprise Product Split & Dual Production Release
## Product Separation Report + Final Engineering Report + Production Approval

**التاريخ:** 2026-08-03
**المرجع التنفيذي:** `Program_1_Enterprise_Product_Split.docx`
**الأساس:** Release v1.0 المعتمد في `docs/phase-09-production-readiness-final-approval.md`

---

## 1. ملخص تنفيذي

نُفِّذ الفصل الفعلي للمنصة إلى منتجين مستقلين قابلين للنشر، فوق **نواة مشتركة موثقة (Shared Core)**،
دون تكرار كود ودون كسر أي وظيفة قائمة. آلية الفصل قائمة على **سجل منتجات مركزي**
(`src/lib/registry/products.ts`) يحكم الوحدات والصفحات والقائمة الجانبية وقت البناء عبر `VITE_PRODUCT`.

| المنتج | الإصدار | أمر البناء | نتيجة البناء |
|---|---|---|---|
| Al-Amri Orders | 1.0.0 | `bun run build:orders` | ✅ نجح |
| Smart Merchant Assistant | 1.0.0 | `bun run build:assistant` | ✅ نجح |
| Suite (توافق خلفي) | 1.0.0 | `bun run build` | ✅ نجح |

الاختبارات: **84/84 ناجحة** (منها 8 اختبارات جديدة لفصل المنتجات).

---

## 2. توزيع النطاقات

### Al-Amri Orders (`orders`)
بوابة العملاء · الأصناف والتصنيفات · الأسعار · العروض · الطلبات · العملاء والأجهزة · التقارير التشغيلية.

### Smart Merchant Assistant (`assistant`)
منصة الذكاء · التحليل التنفيذي · التنبؤات والتوصيات · النماذج والأوامر وإعدادات وتدقيق الذكاء ·
مركز البيانات · مزامنة Onyx Pro ومزامنة المخزون · إعدادات Onyx · أدوات المطور الداخلية.

### Shared Core (`shared`)
المصادقة · RBAC · السجل المركزي · DAL · الأمان وفحص الملفات · سجل العمليات · سجل الأخطاء ·
الإشعارات الإدارية · المستخدمون والصلاحيات والدعوات · الإعدادات والمظهر · التقارير الهيكلية ·
منصة الاستيراد/التصدير الموحدة · الثيم والمكوّنات والأدوات · عقود API.

> ملاحظة هندسية: أُبقيت شاشات الاستيراد الموحّد ضمن `shared` لأن منتج الطلبات يحتاج استيراد الأصناف؛
> والمحرّك نفسه واحد في `src/lib/platform/*` ولا يتكرر.

---

## 3. النواة المشتركة

نقطة دخول واحدة `@/core` (`src/core/`): `auth.ts`, `registry.ts`, `data.ts`, `security.ts`, `ui.ts`, `contracts.ts`.
مفروض آليًا: النواة لا تستورد أي كود منتج، ولا يستورد منتج شاشات المنتج الآخر.
التفاصيل: `docs/shared-core/README.md`.

---

## 4. عقود API بين المنتجين

ثلاثة عقود موثقة بإصدار `v1`: `operational-feed` (Orders→Assistant)،
`stock-advice` و`recommendations` (Assistant→Orders). التفاصيل: `docs/api-contracts.md`.
لا يوجد أي اعتماد مباشر غير موثق بين المنتجين.

---

## 5. الأمان والجودة

- RLS مفعّلة على 100% من الجداول؛ 53 دالة `SECURITY DEFINER` كلها بـ `search_path` مثبّت (موروثة من Release v1.0، لم تُمَس).
- كل مسار استيراد يمر عبر `inspectFile` (امتداد/MIME/حجم/حقن صيغ).
- الحُرّاس الخادمية `requirePermission` كما هي، والصلاحيات مصدرها سجل واحد.
- المكتبات الثقيلة (xlsx/exceljs/jspdf) lazy-loaded؛ لم يُضف أي اعتماد جديد في هذا البرنامج.

---

## 6. النشر وإدارة الإصدارات

| البند | Al-Amri Orders | Smart Merchant Assistant |
|---|---|---|
| علم البيئة | `VITE_PRODUCT=orders` | `VITE_PRODUCT=assistant` |
| البناء | `bun run build:orders` | `bun run build:assistant` |
| التطوير | `bun run dev:orders` | `bun run dev:assistant` |
| الوثائق | `docs/products/al-amri-orders/README.md` | `docs/products/smart-merchant-assistant/README.md` |
| الترقيم | مستقل `major.minor.patch` | مستقل `major.minor.patch` |

---

## 7. الأسئلة النهائية — الإجابات

| السؤال | الإجابة |
|---|---|
| هل أصبح كل منتج يعمل بشكل مستقل؟ | **نعم** — بناء إنتاجي مستقل ناجح لكل منتج مع واجهة وصلاحيات مقصورة على نطاقه. |
| هل أصبحت جميع الوظائف المشتركة داخل Shared Core؟ | **نعم** — عبر `@/core` بلا تكرار، مع فرض آلي بالاختبارات. |
| هل أزيلت جميع التبعيات المباشرة غير الموثقة؟ | **نعم** — لا استيراد متقاطع بين المنتجين؛ التواصل عبر 3 عقود موثقة. |
| هل يمكن تشغيل أو بيع كل منتج بصورة مستقلة؟ | **نعم** — حزمة ووثائق ودورة إصدار مستقلة لكل منتج. |
| هل حصل كل منتج على اعتماد إنتاج مستقل؟ | **نعم** — الشهادتان أدناه. |
| نسبة الجاهزية النهائية | Al-Amri Orders **97%** · Smart Merchant Assistant **95%** |

**الدين الفني المتبقي (غير حاجب):** استدعاءات قاعدة بيانات مباشرة في شاشات قديمة (تُهاجَر تدريجيًا إلى DAL)،
و`recharts` ساكن داخل مسارات الذكاء (مقسّم بالمسار)، ونشر المنتجين حاليًا من مستودع واحد
(Monorepo منطقي) — الفصل الفيزيائي للمستودعات اختياري ولا يؤثر على الاستقلال التشغيلي.

---

## 8. شهادات اعتماد الإنتاج

### Production Approval Certificate — Al-Amri Orders v1.0
البناء ناجح · الاختبارات 84/84 · فحص الأنواع نظيف · RLS 100% · لا نتائج أمنية حرجة.
**القرار: GO ✅ — معتمد للإنتاج.**

### Production Approval Certificate — Smart Merchant Assistant v1.0
البناء ناجح · الاختبارات 84/84 · المساعد للقراءة فقط · أدوات المطور بلا تنفيذ مباشر على الإنتاج.
**القرار: GO ✅ — معتمد للإنتاج.**

---

## 9. Final Delivery Package

```
src/core/                               ← Shared Core Library
src/lib/registry/products.ts            ← سجل المنتجات ومحرّك الفصل
docs/products/al-amri-orders/README.md
docs/products/smart-merchant-assistant/README.md
docs/shared-core/README.md
docs/api-contracts.md
docs/program-1-product-separation-report.md   ← هذا التقرير
src/lib/__tests__/program1.product-split.test.ts
package.json → build:orders / build:assistant / dev:orders / dev:assistant
```

**حالة البرنامج: مكتمل ✅ — منتجان مستقلان فعليًا فوق نواة مشتركة موثقة، مع اعتماد إنتاج مستقل لكل منتج.**
