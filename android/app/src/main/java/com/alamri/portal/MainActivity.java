package com.alamri.portal;

import android.os.Bundle;

import androidx.core.splashscreen.SplashScreen;

import com.getcapacitor.BridgeActivity;

/**
 * بوابة العامري الذكية — النشاط الرئيسي.
 *
 * الحماية ضد التقاط الشاشة وتسجيلها مفعّلة افتراضيًا عبر FLAG_SECURE،
 * وتُعاد تلقائيًا عند إنشاء النشاط أو استئنافه من الخلفية.
 * لا يوجد أي عنصر مرئي أو تنبيه للمستخدم.
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // تركيب شاشة البداية الرسمية ثم تسليم النشاط إلى سمة التطبيق (postSplashScreenTheme).
        // بدون هذا الاستدعاء تبقى سمة شاشة البداية مطبَّقة على النافذة فلا تظهر الواجهة إطلاقًا.
        SplashScreen.installSplashScreen(this);
        registerPlugin(ScreenProtectionPlugin.class);
        super.onCreate(savedInstanceState);
        // افتراضيًا: الحماية مفعّلة على كل النوافذ منذ أول إطار.
        ScreenProtection.apply(this, ScreenProtection.isEnabled());
    }


    @Override
    public void onResume() {
        super.onResume();
        // إعادة التفعيل عند العودة من الخلفية أو إعادة إنشاء النشاط.
        ScreenProtection.apply(this, ScreenProtection.isEnabled());
    }
}
