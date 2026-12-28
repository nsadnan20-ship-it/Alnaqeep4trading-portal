# بوابة العامري للمواد الغذائية — دليل الإطلاق التجاري

## 1. المستودع الخاص (GitHub Private)

من قائمة **+ → GitHub → Connect project** ثم اختر إنشاء مستودع **Private**.
بعدها يصبح GitHub هو المصدر الأساسي للكود مع مزامنة ثنائية الاتجاه وسجل كامل للإصدارات.

## 2. النشر والاستضافة

- النشر الرسمي عبر زر **Publish** → يصدر التطبيق على شبكة توزيع عالمية (CDN) مع HTTPS تلقائي وضغط Brotli/Gzip وCache صحيح للأصول المُبصَّمة.
- تغييرات الواجهة تحتاج ضغط **Update** في نافذة النشر؛ تغييرات الخادم وقاعدة البيانات تُنشر فوراً.
- بديل: بعد ربط GitHub يمكن نشر نفس المستودع على Vercel أو Cloudflare Pages مباشرة (المشروع TanStack Start + Vite، متوافق مع الاثنين).

## 3. الدومين الرسمي

**Project Settings → Domains → Connect Domain** (أو شراء دومين جديد من نفس الصفحة).

سجلات DNS المطلوبة:

```text
A     @      185.158.133.1
A     www    185.158.133.1
TXT   _منصة التطوير   <قيمة التحقق الظاهرة في الشاشة>
```

شهادة HTTPS تُصدر تلقائياً بعد التحقق. اجعل `alameri.com` هو Primary وسيتحول `www` إليه.

## 4. إخفاء أي إشارة لمنصة التطوير

- تم إخفاء شارة المحرر من النسخة المنشورة.
- تمت إزالة أي نص يذكر منصة البناء من شاشات الإدارة.
- الاسم والأيقونات والـ manifest كلها باسم «بوابة العامري للمواد الغذائية».

## 5. قاعدة البيانات

- PostgreSQL مع RLS مفعّل على كل الجداول وصلاحيات محددة لكل دور.
- تمت إضافة فهارس أداء شاملة (منتجات، طلبات، إشعارات، جداول الذكاء الاصطناعي، سجلات التدقيق) لدعم آلاف المنتجات والعملاء.
- بحث عربي كامل النص عبر `search_products`.

## 6. الصور

- تحويل تلقائي إلى WebP/AVIF عند الرفع مع إزالة الميتاداتا وتصغير الأبعاد (`src/lib/image-optimize.ts`).
- معالجة الصور القديمة دفعة واحدة من `/admin/images`.
- `SmartImage` يطبّق Lazy Loading وفك ترميز غير متزامن.

## 7. تطبيق PWA

- `public/manifest.webmanifest` + أيقونات 192/512 + apple-touch-icon.
- Service Worker مضبوط للتحديث التلقائي ويعمل في الإنتاج فقط (معطّل داخل المعاينة لتفادي الكاش القديم).
- قابل للتثبيت على الهاتف والكمبيوتر.

## 8. الأدوار والصلاحيات

`system_admin` · `admin` · `manager` · `warehouse` · `accountant` · `customer_manager` · `customer`

كل العمليات الحساسة (الأسعار، المخزون، الحذف، تغيير الصلاحيات) تُسجَّل في `audit_logs` مع القيمة القديمة والجديدة.

## 9. النسخ الاحتياطي

نسخ احتياطي يومي تلقائي على مستوى الخادم مع إمكانية الاستعادة الزمنية.
لتصدير نسخة يدوية: **Cloud → Advanced settings → Export data**.

## 10. المراقبة

`/admin/health` — حالة قاعدة البيانات والتخزين والخدمات، عدد المستخدمين والمنتجات والطلبات.
`/admin/errors` — سجل الأخطاء المباشر.
`/admin/import-logs` — سجل عمليات الاستيراد.

## 11. تطبيق كمبيوتر (Windows)

المشروع يبني ملفات ثابتة، لذا يمكن تغليفه بـ Electron أو Tauri دون إعادة بناء:

```bash
npm i -D electron @electron/packager
npx vite build
npx @electron/packager . "بوابة العامري" --platform=win32 --arch=x64 --out=release
```

## 12. تطبيق جوال

نفس الكود يعمل عبر Capacitor:

```bash
npm i @capacitor/core @capacitor/cli && npx cap init
npx cap add android && npx cap add ios
npx vite build && npx cap sync
```

يستخدم نفس قاعدة البيانات ونفس الـ API بدون تعديل.

## 13. إدارة الإصدارات

`Development` (المعاينة) → `Testing` (فرع في GitHub + Preview Deployment) → `Production` (زر Publish).
لا تُعدَّل نسخة العملاء مباشرة.

## 14. قائمة التحقق قبل الإعلان

- [ ] ربط GitHub Private
- [ ] ربط الدومين وتفعيل HTTPS
- [ ] النشر الأول (Publish)
- [ ] التأكد من عمل التثبيت PWA على الهاتف
- [ ] إنشاء حساب المدير الأساسي من `/setup-owner`
- [ ] حذف البيانات التجريبية ووضع Demo
- [ ] اختبار: تسجيل دخول، طلب، بحث، أسعار حسب الشريحة، الصلاحيات
- [ ] اختبار الإدارة: منتجات، مخزون، عملاء، تقارير
- [ ] التحقق من `/admin/health` بالكامل أخضر

## حماية الشاشة الأصلية (FLAG_SECURE)

- الطبقة الأصلية: Capacitor (`capacitor.config.ts`, `android/`, `ios/`).
- Android: `ScreenProtection.java` (إعداد مركزي + FLAG_SECURE)، `ScreenProtectionPlugin.java` (جسر الويب)،
  و`MainActivity.java` يطبّق الحماية في `onCreate` ويعيدها في `onResume`.
  النتيجة: منع Screenshot وتسجيل الشاشة وإخفاء المحتوى في Recent Apps — بصمت وبلا أي عنصر واجهة.
- iOS: `ScreenProtectionPlugin.swift` — تمويه في App Switcher وأثناء `UIScreen.isCaptured`
  واكتشاف Screenshot (Apple لا تتيح المنع الكامل).
- الإعداد المركزي في طبقة الويب: `src/lib/security/screen-protection.ts`
  (`SCREEN_PROTECTION_ENABLED` + `PUBLIC_ROUTES`). كل الشاشات محمية افتراضيًا،
  والشاشات العامة فقط (البداية/الدخول/استعادة كلمة المرور/الانضمام/العرض التجريبي) مستثناة.

### البناء والتشغيل على جهاز Android حقيقي

```bash
bun run build          # يخرج إلى .output/public
bunx cap sync android
bunx cap open android  # ثم Run على الجهاز
```
اختبر: التقاط صورة، تسجيل الشاشة، شاشة Recent Apps، والعودة من الخلفية.
