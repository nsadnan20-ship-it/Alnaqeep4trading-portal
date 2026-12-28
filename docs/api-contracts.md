# API Contracts Documentation — Program 1

**الإصدار:** v1 · المصدر البرمجي: `src/core/contracts.ts`

كل تواصل بين «Al-Amri Orders» و«Smart Merchant Assistant» يمر عبر هذه العقود حصرًا.
يُمنع استيراد أي وحدة داخلية من منتج إلى آخر.

## 1) Operational Data Feed — `operational-feed`

- **الاتجاه:** Orders → Assistant
- **النقل:** HTTP (`POST /api/public/onyx/ingest`, وضع التغذية الداخلية)
- **المصادقة:** مفتاح تكامل (`onyx_config.api_key_hash`) + حد معدلي 10/دقيقة + حد 20,000 صف / 5MB
- **الطلب:** `OperationalFeedRequest { since?, datasets[], limit? }`
- **الاستجابة:** `OperationalFeedResponse { contract, generated_at, products?, orders?, customers? }`
- **الخصوصية:** لا تُرسل أسماء أو هواتف العملاء؛ يُستخدم `customer_code` فقط.

## 2) Stock Advice — `stock-advice`

- **الاتجاه:** Assistant → Orders
- **النقل:** Server Function
- **المصادقة:** جلسة مستخدم + صلاحية `ai.insights.view`
- **الطلب:** `StockAdviceRequest { skus[] }`
- **الاستجابة:** `StockAdviceResponse { contract, items[{ sku, suggested_order_qty, days_of_cover, status }] }`

## 3) AI Recommendations Read Model — `recommendations`

- **الاتجاه:** Assistant → Orders
- **النقل:** نموذج قراءة في قاعدة البيانات (`public.ai_insights`) عبر DAL (`aiRepo`)
- **المصادقة:** RLS + صلاحية `ai.insights.view`
- **الشكل:** `RecommendationDTO[]`

## سياسة الإصدارات

- كل عقد يحمل `contract: "v1"`.
- أي تغيير كاسر ⇐ عقد جديد `v2` مع فترة تعايش لا تقل عن إصدار واحد.
- التغييرات غير الكاسرة (حقول اختيارية جديدة) مسموحة داخل v1.
- تُفحص سلامة سجل العقود آليًا في `src/lib/__tests__/program1.product-split.test.ts`.
