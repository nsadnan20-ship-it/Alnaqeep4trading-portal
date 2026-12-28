# بناء نسخة إنتاج آمنة لتطبيق «بوابة العامري الذكية» (Android)

الهدف: ملف تثبيت لا يُحظر من Google Play Protect، بدون أي تحايل على الحماية.

## 1. الإصدارات المعتمدة

| العنصر | القيمة |
|---|---|
| compileSdk / targetSdk | 36 (Android 16) |
| minSdk | 24 |
| Android Gradle Plugin | 8.13.0 |
| Gradle | 8.14.3 |
| Java | 21 |
| Capacitor | 8.x |
| androidx.appcompat | 1.7.1 |
| androidx.core / splashscreen / webkit | 1.17.0 / 1.2.0 / 1.14.0 |

## 2. مفتاح التوقيع (مرة واحدة فقط)

```bash
keytool -genkeypair -v -keystore alamri-release.jks \
  -alias alamri -keyalg RSA -keysize 4096 -validity 10000
cp android/keystore.properties.example android/keystore.properties  # ثم املأ القيم
```

- احتفظ بنسخة احتياطية آمنة من `alamri-release.jks` — فقدانه يمنع تحديث التطبيق مستقبلًا.
- الملفان `keystore.properties` و `*.jks` مستثنيان من git.
- اسم الحزمة ثابت: `com.alamri.portal` — لا يُغيَّر أبدًا حتى تُعامل الإصدارات الجديدة كتحديث.

## 3. البناء

```bash
bun run build            # بناء الويب (.output/public)
bunx cap sync android
cd android && ./gradlew clean bundleRelease   # AAB لمتجر Play
./gradlew assembleRelease                     # APK للتوزيع المباشر
```

المخرجات:
- `android/app/build/outputs/bundle/release/app-release.aab`
- `android/app/build/outputs/apk/release/app-release.apk`

## 4. التحقق قبل التوزيع

```bash
# التوقيع v1..v4 وصحته
apksigner verify --print-certs --verbose app-release.apk
# targetSdk والصلاحيات والعلم debuggable
aapt2 dump badging app-release.apk | grep -E "targetSdk|permission|debuggable"
```

المطلوب: `targetSdkVersion:'36'`، `Verified using v2/v3 scheme: true`، ولا يظهر `application-debuggable`.

## 5. ما تم تشديده في الكود

- `allowBackup=false` + قواعد `backup_rules` و `data_extraction_rules` (Android 12+) لمنع استخراج بيانات الجلسة.
- `network_security_config`: HTTPS إلزامي، `cleartextTrafficPermitted=false`، شهادات النظام فقط (لا شهادات مستخدم).
- الصلاحيات = الحد الأدنى: `INTERNET`, `ACCESS_NETWORK_STATE`, `POST_NOTIFICATIONS` (Android 13+).
- كل المكوّنات صريحة في `exported`: النشاط الوحيد `exported=true` بلا مخططات روابط مفتوحة، و`FileProvider` مغلق (`exported=false`).
- `enableOnBackInvokedCallback=true` لتوافق زر الرجوع التنبؤي في Android 13+.
- نسخة الإصدار: `debuggable=false`، `minifyEnabled`, `shrinkResources`، وإزالة سجلات `Log` — بلا أي مفاتيح أو أسرار داخل الحزمة.
- `FLAG_SECURE` وحماية الشاشة الأصلية باقية كما هي.

## 6. اختبار ميداني مطلوب من جهازك

هذه الخطوات تحتاج جهاز Android حقيقي ولا يمكن تنفيذها من بيئة البناء:

1. تثبيت نظيف للـ APK الموقّع على جهاز Android 14/15/16 — يجب ألا تظهر رسالة «تطبيق غير آمن / أُنشئ لإصدار قديم».
2. تحديث فوق نسخة سابقة بنفس المفتاح — يجب أن يتم بدون إلغاء تثبيت.
3. تسجيل دخول/خروج، البصمة، الإشعارات، الطلبات، الروابط الخارجية.
4. `Play Protect → فحص التطبيق`: يجب أن تكون النتيجة «لم يتم العثور على مشاكل».
