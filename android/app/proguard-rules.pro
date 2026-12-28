# قواعد التصغير/التعتيم لنسخة الإنتاج — بوابة العامري الذكية

# Capacitor يعتمد على الانعكاس للعثور على الإضافات (Plugins)
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keep class * extends com.getcapacitor.Plugin { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}

# إضافات المشروع الأصلية (حماية الشاشة)
-keep class com.alamri.portal.** { *; }

# واجهات JavaScript داخل WebView
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# إزالة سجلات التصحيح من نسخة الإنتاج
-assumenosideeffects class android.util.Log {
    public static *** d(...);
    public static *** v(...);
    public static *** i(...);
}

-keepattributes *Annotation*, Signature, InnerClasses, EnclosingMethod
