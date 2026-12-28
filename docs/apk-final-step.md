# إصدار APK الموقّع — بوابة العامري الذكية

## الحالة المعتمدة

- الحزمة: `com.alamri.portal`
- الإصدار: `2.2.1`
- رقم البناء: `4`
- الحد الأدنى: Android 7.0 (API 24)
- الهدف: Android 16 (API 36)
- اسم ملف الإصدار الثابت: `alamri-portal-release.apk`

## مسار الإصدار

`.github/workflows/android-release.yml` يبني Release موقّعًا من أحدث commit في `main`، ويتحقق من الحزمة والإصدار وtargetSdk والتوقيع وعدم قابلية التنقيح، ثم ينشر APK باسم الأصل الثابت.

الحاجز الموجود في `scripts/build-android.mjs` يرفض إنشاء أصول الويب إذا غاب أحد المتغيرين:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

وهذا يمنع رفع حزمة تعمل ظاهريًا ثم تتوقف برسالة «حدث خطأ غير متوقع».

## الأسرار المطلوبة

| الاسم | الغرض |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | مفتاح توقيع الإصدار بصيغة Base64 |
| `ANDROID_KEYSTORE_PASSWORD` | كلمة مرور keystore |
| `ANDROID_KEY_ALIAS` | الاسم المستعار للمفتاح |
| `ANDROID_KEY_PASSWORD` | كلمة مرور المفتاح |
| `VITE_SUPABASE_URL` | عنوان مشروع Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | المفتاح العام |
| `VITE_SUPABASE_PROJECT_ID` | معرّف المشروع |

لا تُكتب قيم الأسرار في المستودع أو السجلات.

## إصدار النسخة الحالية

الوسم الصحيح لهذه النسخة هو:

```bash
git tag v2.2.1
git push origin v2.2.1
```

قبل إنشاء أي وسم جديد يجب تحديث الأرقام معًا في:

1. `android/app/build.gradle`
2. `src/lib/app-release.ts`
3. متغيرات `EXPECTED_VERSION_*` في مسار الإصدار

## رابط التنزيل

- الصفحة: `https://alamri.app/download`
- الرابط الثابت: `https://alamri.app/api/public/download/android`

المسار الثابت يمرّر ملف APK من داخل النطاق مع دعم Range والاستئناف. ولأن مستودع الإصدار خاص، يحتاج تشغيل الخادم إلى `GITHUB_PERSONAL_ACCESS_TOKEN` للقراءة، أو إلى رابط مباشر مضبوط في `ANDROID_APK_URL`.
