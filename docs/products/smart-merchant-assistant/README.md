# Smart Merchant Assistant v1.0 — دليل المنتج

**المنتج:** منصة الذكاء التجاري والتحليل التنفيذي
**الإصدار:** 1.0.0 · **حالة الاعتماد:** معتمد للإنتاج
**وضع البناء:** `VITE_PRODUCT=assistant`

## النطاق الوظيفي

| المجال | المسارات |
|---|---|
| منصة الذكاء | `/admin/ai`, `/admin/ai/reports`, `/admin/ai/alerts`, `/admin/ai/tasks`, `/admin/ai/assistant` |
| التحليل التنفيذي | `/admin/ai/executive` |
| التوصيات والتنبؤات | `/admin/ai/insights` |
| النماذج والأوامر والإعدادات والتدقيق | `/admin/ai/models`, `/admin/ai/prompts`, `/admin/ai/settings`, `/admin/ai/audit` |
| مركز البيانات | `/admin/data-center` |
| تكامل Onyx Pro | `/admin/onyx`, `/admin/ai/sync`, `/admin/ai/stock-sync` |
| منصة الاستيراد/التصدير الموحدة | `src/lib/platform/*` + `/admin/import`, `/admin/import-logs` |
| أدوات المطور (داخلي) | `/admin/dev-ai`, `/admin/dev-ai/patches`, `/admin/dev-ai/audit`, `/admin/dev-ai/settings` |

خارج النطاق: بوابة العملاء، الطلبات، الأصناف، الأسعار، العروض — ضمن Al-Amri Orders.

## التشغيل والنشر

```bash
bun run dev:assistant
bun run build:assistant
```

## قواعد أمان خاصة

- المساعد الذكي للقراءة فقط: لا يكتب في جداول التشغيل.
- أدوات المطور لا تنفّذ أي تعديل مباشر على الإنتاج؛ كل تعديل يمر عبر Pull Request.
- كل ملف يدخل عبر الاستيراد يمر بفحص `inspectFile` من النواة المشتركة.

## التكامل مع المنتج الآخر

عبر `docs/api-contracts.md` فقط: يستقبل `operational-feed`، ويصدّر `stock-advice` و`recommendations`.
