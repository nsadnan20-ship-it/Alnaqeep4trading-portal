# بناء APK إصدار موقّع تلقائيًا عبر GitHub Actions

المسار: `.github/workflows/android-release.yml`
لا يوجد أي سر داخل المستودع — كل شيء يُقرأ من GitHub Secrets، والمفتاح يُحذف بعد البناء.
اسم الحزمة ثابت `com.alamri.portal`، ولا تغيير في التطبيق أو البيانات.

## 1) الأسرار المطلوبة (Settings → Secrets and variables → Actions)

| الاسم | القيمة |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | محتوى `alamri-release.jks` مُرمَّزًا Base64 |
| `ANDROID_KEYSTORE_PASSWORD` | كلمة مرور المخزن |
| `ANDROID_KEY_ALIAS` | `alamri` |
| `ANDROID_KEY_PASSWORD` | كلمة مرور المفتاح |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_PROJECT_ID` | قيم الواجهة العامة (اختيارية إن كانت مضمّنة أصلًا) |

ترميز المفتاح إلى Base64:

```powershell
# Windows PowerShell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\alamri\app\alamri-release.jks")) | Set-Clipboard
```

```bash
# macOS / Linux
base64 -w0 alamri-release.jks
```

الصق الناتج كاملًا في `ANDROID_KEYSTORE_BASE64`.

## 2) التشغيل

- يدويًا: تبويب **Actions** → *Build Signed Release APK* → **Run workflow**.
- تلقائيًا: عند دفع وسم إصدار مثل `v2.1.0`.

## 3) ما ينفّذه الـWorkflow

`npm install` → `npm run build` → `npx cap sync android` → `gradlew clean assembleRelease`

ثم تحقق إلزامي قبل الرفع:

- التوقيع بمخطط v2 (وv1/v3/v4 حسب إعداد المشروع) — يفشل البناء إن لم يكن موقّعًا.
- `package: name='com.alamri.portal'`.
- **عدم** وجود `application-debuggable` — أي ناتج Debug يوقف الـWorkflow.

لا يوجد أي مسار Debug ولا توقيع Debug في هذا الـWorkflow؛ وإن غاب سر المفتاح يفشل البناء فورًا بدل إنتاج ملف غير موقّع.

## 4) التنزيل

بعد نجاح التشغيل، من صفحة الـRun نزّل الـArtifact باسم **`alamri-portal-release-apk`** (يحتوي `app-release.apk`، صالح 30 يومًا).
