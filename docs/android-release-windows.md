# بناء APK إصدار موقّع على Windows — خطوة بخطوة

اسم الحزمة ثابت `com.alamri.portal`، والتوقيع مفتاح إنتاج ثابت. لا يوجد أي استخدام لتوقيع Debug.
لا يتغيّر شيء في قاعدة البيانات أو الحسابات أو الوظائف — البناء عملية تغليف فقط.

---

## 0) المتطلبات (مرة واحدة)

ثبّت على Windows 10/11:

1. **Node.js LTS 20+** — https://nodejs.org
2. **Java JDK 21** (Temurin) — https://adoptium.net
3. **Android Studio** (يجلب Android SDK 36 + build-tools) — https://developer.android.com/studio
   بعد التثبيت: `More Actions → SDK Manager → SDK Platforms` فعّل **Android 16 (API 36)**، ومن `SDK Tools` فعّل **Android SDK Build-Tools** و **Platform-Tools**.

ثم افتح **PowerShell** وثبّت متغيرات البيئة (مرة واحدة):

```powershell
setx JAVA_HOME "C:\Program Files\Eclipse Adoptium\jdk-21"
setx ANDROID_HOME "$env:LOCALAPPDATA\Android\Sdk"
setx PATH "$env:PATH;$env:LOCALAPPDATA\Android\Sdk\platform-tools;$env:LOCALAPPDATA\Android\Sdk\build-tools\36.0.0"
```

أغلق نافذة PowerShell وافتح واحدة جديدة بعد هذا الأمر.

---

## 1) جلب المشروع

من منصة التطوير: `GitHub → Connect` ثم استنسخ المستودع، أو نزّل ZIP وفكّه.

```powershell
cd C:\alamri
git clone <رابط-المستودع> app
cd app
npm install
```

---

## 2) إنشاء مفتاح التوقيع (مرة واحدة في العمر)

```powershell
cd C:\alamri\app
keytool -genkeypair -v -keystore alamri-release.jks -alias alamri -keyalg RSA -keysize 4096 -validity 10000
```

سيسألك عن كلمة مرور المخزن، ثم الاسم والمؤسسة والدولة (اكتب: العامري لتجارة المواد الغذائية / YE).

> **مهم جدًا:** احفظ نسخة من `alamri-release.jks` وكلمتي المرور في مكان آمن (USB + مدير كلمات مرور).
> فقدان هذا الملف يعني أنك لن تستطيع إصدار تحديث لنفس التطبيق أبدًا، وسيُعامل أي إصدار لاحق كتطبيق مختلف.

### ربط المفتاح بالبناء

أنشئ الملف `C:\alamri\app\android\keystore.properties` بهذا المحتوى (املأ كلمتي المرور):

```
storeFile=../../alamri-release.jks
storePassword=كلمة_مرور_المخزن
keyAlias=alamri
keyPassword=كلمة_مرور_المفتاح
```

هذا الملف مستثنى من git تلقائيًا ولا يُرفع إلى المستودع.

---

## 3) البناء (يُعاد في كل إصدار جديد)

```powershell
cd C:\alamri\app
npm run build
npx cap sync android
cd android
.\gradlew.bat clean assembleRelease
```

الناتج:

```
C:\alamri\app\android\app\build\outputs\apk\release\app-release.apk
```

ولمتجر Google Play (إن أردت النشر لاحقًا):

```powershell
.\gradlew.bat bundleRelease
# → android\app\build\outputs\bundle\release\app-release.aab
```

---

## 4) التحقق من الملف قبل التوزيع

```powershell
cd C:\alamri\app\android\app\build\outputs\apk\release
apksigner verify --print-certs --verbose app-release.apk
aapt2 dump badging app-release.apk | findstr /I "targetSdk package debuggable"
```

النتيجة المطلوبة:

- `Verified using v2 scheme: true` و `v3 scheme: true`
- `package: name='com.alamri.portal'`
- `targetSdkVersion:'36'`
- **لا يظهر** السطر `application-debuggable`

إن ظهر `application-debuggable` فأنت بنيت Debug بالخطأ — أعد `assembleRelease`.

---

## 5) التثبيت والاختبار على جهاز Android حديث

فعّل على الجوال: `الإعدادات → حول الهاتف → اضغط رقم الإصدار 7 مرات → خيارات المطوّر → تصحيح أخطاء USB`، ثم وصّل الجهاز بالكمبيوتر:

```powershell
adb devices
adb install -r app-release.apk     # -r = تحديث فوق النسخة السابقة بدون حذف بيانات
```

أو انسخ الـAPK إلى الجوال وثبّته يدويًا.

### قائمة الاختبار الفعلي (لا يُغلق الموضوع قبل اجتيازها كاملة)

| # | الاختبار | النتيجة المتوقعة |
|---|---|---|
| 1 | تثبيت نظيف على Android 14/15/16 | لا تظهر رسالة «تطبيق غير آمن / أُنشئ لإصدار قديم» |
| 2 | Play Protect → فحص التطبيق | «لم يتم العثور على مشاكل» |
| 3 | تحديث فوق نسخة سابقة (`adb install -r`) | ينجح بدون إلغاء تثبيت وبدون فقدان بيانات |
| 4 | تسجيل الدخول + البصمة | يعمل كالمعتاد |
| 5 | الطلبات: إنشاء/عرض/تصدير | تعمل ومرتبطة بالخادم |
| 6 | الإشعارات | تصل ويُطلب إذن الإشعارات أول مرة |
| 7 | تسجيل الخروج والدخول من جهاز آخر | حماية الجهاز الواحد تعمل |
| 8 | لقطة الشاشة داخل التطبيق | ممنوعة (FLAG_SECURE) |

أرسل لي نتيجة كل بند — إن ظهر أي تحذير أو خلل نعالجه فورًا.

---

## ملاحظة عن سبب المشكلة السابقة

Play Protect يحظر الحزم الموقّعة بمفتاح Debug أو المبنية على targetSdk قديم.
الملف الناتج من الخطوات أعلاه: targetSdk 36، موقّع بمفتاح إنتاج ثابت (v1–v4)، `debuggable=false`،
بلا صلاحيات زائدة، وبـHTTPS إلزامي — فلا سبب لظهور التحذير مجددًا.
