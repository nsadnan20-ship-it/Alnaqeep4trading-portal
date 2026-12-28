# بوابة العامري للمواد الغذائية — AlAmeri Trading Portal

تطبيق تجارة وإدارة متكامل باللغة العربية وواجهة RTL، مبني باستخدام **React 19 + TanStack Start + Vite + Nitro**، مع PostgreSQL/Supabase، ويدعم PWA وتطبيق Android/iOS عبر Capacitor.

## المستودع ومصدر النسخة

- المستودع: https://github.com/nsadnan20-ship-it/Alnaqeep4trading-portal
- الفرع التشغيلي: `main`
- المصدر المستقل المستورد: `alameri-standalone-source-ef867936`
- SHA-256 لحزمة المصدر: `7f4866173f660b1ebb1cdc88b893d2d17155c330a61f646e59a79711ac352270`
- مصدر التطبيق الأصلي كان ضمن أرشيف العامري في `Aghbari-Public-Archives`.
- يتضمن المستودع ملفات التطبيق، 93 ترحيلاً SQL (90 أصلية و3 ترحيلات إضافية)، الاختبارات، أصول PWA وCapacitor؛ ولا يتضمن ملف قاعدة البيانات الاحتياطي أو ملفات `.env` أو مفاتيح التوقيع.

## المتطلبات

- Node.js 22
- Bun (يستخدم المستودع `bun.lock`)

## التطوير والبناء

```bash
bun install --frozen-lockfile
bun run dev
```

الأوامر الأساسية:

```bash
bun run typecheck
bun test
bun run build
bun run build:orders
bun run build:assistant
bun run build:standalone
bun run verify:config
bun run verify:independence
```

## إعداد البيئة

انسخ `.env.example` إلى `.env` محليًا، أو أدخل القيم في Vercel Project Settings → Environment Variables. لا تضع أي أسرار في Git.

### Supabase

تحتاج الواجهة والمتصفح إلى:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

ويحتاج الخادم إلى:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` — سر خادمي فقط، ممنوع وضعه في أي متغير يبدأ بـ `VITE_` أو إرساله للمتصفح.
- `SUPABASE_PROJECT_ID`

قاعدة المشروع لا تُختار تلقائيًا: يجب أن تشير هذه المتغيرات إلى مشروع Supabase مستقل تم التحقق منه، مع مراجعة RLS وبيانات Auth وStorage قبل توجيه التطبيق إليه. راجع [دليل الإطلاق المستقل](docs/LAUNCH.md).

### خدمات اختيارية

تحتاج ميزات الذكاء الاصطناعي والموصلات إلى تكوين مزود مستقل عند تشغيلها:

- `AI_GATEWAY_URL`
- `AI_GATEWAY_API_KEY` (عند اشتراطه من المزود)
- `CONNECTOR_GATEWAY_URL`
- `GITHUB_API_KEY` أو `GITHUB_PERSONAL_ACCESS_TOKEN` حسب تكامل GitHub المستخدم.

إعدادات PWA والإصدار:

- `VITE_PWA_PRODUCTION_HOSTS` — أسماء النطاقات المسموح لها بسلوك PWA في الإنتاج، مفصولة بفواصل.
- `ANDROID_RELEASE_REPO`
- `ANDROID_APK_URL`

قيم المفاتيح والأسرار لا تُحفظ في ملفات المستودع. استخدم أقل صلاحيات لازمة، ودوّر المفاتيح القديمة التي سبق أن كانت في ملفات أو أنظمة عامة.

## النشر على Vercel

المشروع مجهّز بـ `vercel.json` وNitro لـ TanStack Start. إعدادات البناء المقترحة:

- Framework Preset: **TanStack Start**
- Root Directory: `.`
- Node.js: **22.x**
- Install Command: `bun install --frozen-lockfile`
- Build Command: `bun run build`

ابدأ ببيئة Preview مرتبطة بقاعدة Supabase اختبارية منفصلة. اختبر تسجيل الدخول والطلبات والمخزون والمالية والصلاحيات ورفع الصور قبل استخدام Production أو ربط النطاق. لا تغيّر DNS أو بيئة الإنتاج حتى تمر اختبارات القبول.

## حالة التشغيل الفعلية — 28 ديسمبر 2026

- المصدر اجتاز GitHub Quality Gate: TypeScript، 265 اختباراً، وبناء الإنتاج وOrders وAssistant والويب المستقل.
- مشروع Supabase مستقل: `cvrrxtguzzzsvdcsrjzr` في `eu-central-1`. طُبقت عليه 93 ترحيلاً SQL (90 من المصدر وثلاثة ترحيلات لتقوية الأمان والتخزين).
- القاعدة تحتوي 73 جدولاً عاماً، وجميعها مفعّل عليها RLS. دوال SECURITY DEFINER لم تعد قابلة للتنفيذ من `anon`، ودوال التريغر الداخلية الـ23 ليست RPC للمستخدمين.
- Bucket الصور `product-images` موجود وخاص؛ القراءة والرفع والحذف تحكمها سياسات Storage.
- مشروع Vercel `alnaqeep4trading-portal` أُنشئ في فريق `Aghbari Technologies`، وضُبط Node 22 وBun ومتغيرات Supabase العامة وبيئة PWA، ومنطقة الوظائف `fra1`.
- لم ينجح النشر بعد: Vercel رفض الربط برسالة `You need to add a Login Connection to your github-limited account first`، وكانت محاولات Git deployment تنتهي بـ `git_info_fail`. لا توجد معاينة ناجحة أو نطاق مخصص حتى الآن.
- لم تُستعد بيانات نسخة PostgreSQL الاحتياطية؛ جداول المنتجات والعملاء والطلبات لا تزال فارغة. تطبيق المخطط ليس استعادة للبيانات.
- مفتاح `SUPABASE_SERVICE_ROLE_KEY` غير متاح عبر اتصال Supabase الحالي، ولذلك لم يُضف إلى Vercel. بعض عمليات الخادم الإدارية وتهيئة المالك تتطلبه، ولا يجوز استبداله بمفتاح Publishable.
- النطاق `alamri.app` لم يُربط؛ حساب Vercel المتصل لا يظهر ملكية النطاق.

**المطلوب قبل التشغيل للعملاء:** تفعيل GitHub Login Connection في حساب Vercel نفسه لحساب `nsadnan20-ship-it`، وإتاحة مفتاح Service Role من لوحة Supabase كقيمة Secret داخل Vercel، ثم استعادة ملف PostgreSQL إلى قاعدة Staging والتحقق من البيانات وAuth وStorage قبل توجيه Production.

## حالة الترحيل

تم استيراد المصدر المستقل إلى هذا المستودع بعد التحقق من بصمة ZIP. كما نجح مسار التحقق السابق على المصدر الأصلي: فحص الأنواع، الاختبارات، بناء التطبيق والمنتجات الفرعية، اختبار مسارات الدخول، وفحص فهرس PostgreSQL الاحتياطي.

**لم تُستعد بيانات نسخة PostgreSQL الاحتياطية إلى قاعدة Supabase الجديدة، ولم ينجح نشر Production أو ربط `alamri.app`.** المخطط والترحيلات مطبقة، لكن بيانات المنتجات والعملاء والطلبات لا تزال غير مستوردة. كما يلزم مفتاح `SUPABASE_SERVICE_ROLE_KEY` للخادم وربط GitHub Login Connection في Vercel. لا تستخدم ملف النسخة الاحتياطية كملف SQL ولا تستعده فوق قاعدة غير فارغة.

## التوثيق

راجع [دليل الإطلاق والترحيل الآمن](docs/LAUNCH.md) قبل إعداد قواعد البيانات أو نشر Production.
