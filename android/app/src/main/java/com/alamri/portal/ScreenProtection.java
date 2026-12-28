package com.alamri.portal;

import android.app.Activity;
import android.view.WindowManager;

/**
 * الإعداد المركزي لحماية الشاشة (FLAG_SECURE).
 *
 * التفعيل هو الوضع الافتراضي لكل الشاشات. يمكن تعطيله مؤقتًا لشاشة عامة
 * (مثل تسجيل الدخول) من طبقة الويب عبر ScreenProtectionPlugin دون تعديل أي شاشة يدويًا.
 */
final class ScreenProtection {

    /** الوضع الافتراضي المعتمد: الحماية مفعّلة. */
    private static volatile boolean enabled = true;

    private ScreenProtection() {}

    static boolean isEnabled() {
        return enabled;
    }

    static void setEnabled(boolean value) {
        enabled = value;
    }

    /** يطبّق أو يزيل FLAG_SECURE على نافذة النشاط (يجب استدعاؤه على خيط الواجهة). */
    static void apply(final Activity activity, final boolean secure) {
        if (activity == null) return;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (secure) {
                    activity.getWindow().setFlags(
                            WindowManager.LayoutParams.FLAG_SECURE,
                            WindowManager.LayoutParams.FLAG_SECURE);
                } else {
                    activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                }
            }
        });
    }
}
