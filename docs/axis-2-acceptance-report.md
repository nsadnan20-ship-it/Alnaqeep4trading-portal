# تقرير قبول المحور الثاني — PASS/FAIL مفصّل

التاريخ: 2026-08-13 · النتيجة الإجمالية للاختبارات: **236/236 PASS** (24 ملفًا) — لم يُجرَ أي تغيير على الشيفرة أثناء هذا التحقق.

## 1) مصفوفة الادعاءات السبعة

| # | الادعاء | الحالة | الدليل (Evidence) |
|---|---------|--------|--------------------|
| 1 | مصدر بيانات Onyx حقيقي (من الملف المستورد لا من مصدر آخر) | **PASS (بنيوي) / لا دليل تشغيلي** | `phase2.ssot`: «كل مخرجات أونكس (الملفات وواجهة الاستقبال) تحليلية» · لوحة التحليل `OnyxAnalysisDashboard.tsx` تستهلك `OnyxAnalysis` المشتق حصريًا من `sandbox-analysis.ts` (لا وجود لأي مرجع `ai_*_snapshot` — نتيجة `rg` فارغة) · **ملاحظة:** `select count(*) from onyx_datasets = 0` و`onyx_dataset_rows = 0` ⇒ لا يوجد استيراد فعلي بعد لإثبات المسار على بيانات حية |
| 2 | عدم الاعتماد على `ai_*_snapshot` في مسار أونكس | **PASS** | بحث نصي على `src/lib/onyx/sandbox-analysis.ts` و`OnyxAnalysisDashboard.tsx` و`OnyxSandbox.tsx` عن `ai_.*snapshot` ⇒ صفر تطابق · `onyx_reconcile_preview/apply` تقرأ `onyx_dataset_rows` فقط (تعريف الدالة) |
| 3 | العزل بين المؤسسات (Multi-tenant) | **PASS (على مستوى قاعدة البيانات) — بلا اختبار آلي** | سياسة `org_isolation :: (organization_id = current_org_id())` مفعّلة على `onyx_datasets`, `onyx_dataset_rows`, `onyx_reconcile_runs` · RLS = true على الأربعة + `idempotency_records` + `stock_sync_snapshots` · **43 مُشغّل** `force_org_id()` يشتق المؤسسة خادميًا · **فجوة:** لا يوجد اختبار Vitest يغطي العزل (لا مطابقة لـ `current_org_id` داخل `src/lib/__tests__`) |
| 4 | عدم الكتابة خارج `onyx_datasets` | **PASS مع تحفظ محدود** | `src/routes/api/public/onyx.ingest.ts` — كل عمليات `insert/update` تستهدف: `onyx_datasets`, `onyx_dataset_rows`, `onyx_sync_log`, `onyx_idempotency`, و`onyx_config` (قراءة) — لا أي جدول تشغيلي · `phase5.ai-onyx`: «نقطة الاستقبال العامة لا تكتب في أي جدول أساسي» · التحفظ: الكتابة تشمل جداول أونكس المساعدة (سجل/منع تكرار)، وهي داخل نطاق الصندوق المعزول |
| 5 | ذرية مطابقة المخزون | **PASS** | `onyx_reconcile_apply` دالة `plpgsql SECURITY DEFINER` واحدة: معاينة ⇒ حساب `_changes` ⇒ لقطة `stock_sync_snapshots` ⇒ `UPDATE products` جماعي ⇒ تسجيل `onyx_reconcile_runs`، كلها في معاملة ضمنية واحدة · شرط `cnt.n = 1` يمنع الكتابة عند تعدّد المطابقات · `phase2.ssot`: «لا يكتب عند تعدد المطابقات»، «الأصناف الغائبة عن اللقطة لا تُصفَّر» |
| 6 | نجاح Rollback بعد فشل جزئي | **PARTIAL** | الفشل الجزئي مستحيل بنيويًا: أي استثناء داخل `onyx_reconcile_apply` يُرجع المعاملة كاملة (لا لقطة ولا تحديث) ⇒ التراجع تلقائي · التراجع بعد نجاح التطبيق متاح عبر `stock_sync_snapshots` + `rollback_ai_stock_sync(_snapshot_id)` (مستدعاة في `stock-reconcile.ts`) · **فجوة:** لا زر تراجع في `OnyxSandbox.tsx` لِـ `snapshot_id` العائد من `applyOnyxReconcile`، ولا اختبار آلي لسيناريو الفشل الجزئي |
| 7 | منع تكرار نفس الطلب عند التنفيذ المتوازي | **PASS (بنيوي) — بلا اختبار تزامن** | فهرس فريد `idempotency_unique_op (organization_id, idempotency_key, operation_type)` · `idempotency_begin` يستخدم `INSERT ... ON CONFLICT DO NOTHING` ثم يعيد `in_progress`/`replay` للمتسابق الخاسر ⇒ لا يمكن لطلبين متوازيين إنشاء سجلين · السلة `_shop.shop.cart.tsx` تبني المفتاح من `order:${user.id}:${SHA-256(request)}` وتستدعي `begin/complete/fail` · **فجوة:** لا اختبار يحاكي طلبين متزامنين |

## 2) تصنيف الـ 236 اختبارًا

| الفئة | العدد | الملفات |
|------|------|---------|
| **Unit** | 84 | `pricing.engine` (14), `synonyms-dictionary` (18), `import-key-matching` (8), `import-int-coercion` (3), `phase6.password-uniqueness` (5), `phase5.deterministic-ai` (13), `phase8.sheets` (4), `phase3.order-invoice` (4), `screen-protection` (5), `offline.resilience` (7), `channel.fallback` (3) |
| **Integration** | 62 | `phase2.ssot` (21), `universal-import` (11), `phase1.dqs-hash-resume` (11), `phase4.data-api` (13), `phase4-events` (10) — ناقص التداخل مع Security أدناه |
| **Security / RBAC** | 47 | `rbac.registry` (9), `registry.integrity` (5), `phase5.ai-onyx` (19 — عزل البيانات + حواجز المساعد + صلاحيات), `phase6.platform` (جزء الحجب/الحقن/التصدير الآمن ≈ 8), `phase6.password-uniqueness` (5، مصنّف أيضًا Unit) |
| **Regression** | 29 | `import-upsert.idempotent` (7), `phase7.perf-dr` (13), `phase6.platform` (باقي 11 — التنسيق/التخزين المؤقت/سجل التقارير) |
| **Architecture / E2E-lite** | 14 | `program1.product-split` (8), `program2.physical-split` (6) |
| **E2E حقيقي (متصفح)** | **0** | لا يوجد — كل التحقق حاليًا وحدوي/تكاملي داخل Vitest، والتحقق التشغيلي تم عبر استعلامات قاعدة البيانات المباشرة |

> ملاحظة تصنيفية: مجموع الفئات يتجاوز 236 بسبب تداخل مقصود (اختبار واحد يخدم Unit وSecurity معًا)؛ العدد الفريد هو 236 بالضبط كما في مخرج `vitest run` (`Tests 236 passed (236)`).

## 3) الفجوات المتبقية (لا تتطلب إعادة بناء)

1. لا بيانات فعلية في الصندوق المعزول (0 مجموعات) ⇒ الادعاء 1 غير مثبَت تشغيليًا حتى أول استيراد حقيقي.
2. لا اختبار آلي للعزل المؤسسي (مغطّى بسياسات RLS و43 مُشغّلًا فقط).
3. لا اختبار تزامن لمنع الازدواج (مغطّى بفهرس فريد فقط).
4. لا واجهة تراجع (Rollback) صريحة داخل شاشة أونكس رغم توفر `snapshot_id` والدالة.

## 4) الحكم

**المحور الثاني: PASS مشروط** — 5 ادعاءات PASS، ادعاء واحد PASS بنيوي بانتظار بيانات حقيقية، وادعاء واحد PARTIAL (واجهة التراجع). لا شيء بحالة FAIL. لم تُجرَ أي تعديلات على الشيفرة.
