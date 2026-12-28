import type { CapacitorConfig } from "@capacitor/cli";

/**
 * إعداد التطبيق الأصلي (Android / iOS) لبوابة العامري الذكية.
 * الحماية ضد التقاط الشاشة تُدار عبر src/lib/security/screen-protection.ts
 * وتُنفَّذ في الطبقة الأصلية عبر FLAG_SECURE (Android).
 */
const config: CapacitorConfig = {
  appId: "com.alamri.portal",
  appName: "بوابة العامري الذكية",
  webDir: "dist/client",
  // مخطط ثابت وصريح: الملفات تُخدَم محليًا من داخل الحزمة عبر https://localhost
  // (أصل آمن، لا يحتاج أي اتصال شبكي لعرض الواجهة الأولى).
  server: {
    androidScheme: "https",
    iosScheme: "https",
    hostname: "localhost",
  },
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    contentInset: "always",
  },
};


export default config;
