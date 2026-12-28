# 09 — الخدمات والتكاملات

> 13 خدمة — 2026-08-01 23:33 UTC

## المصادقة (`auth`)

- **الملفات:** `src/hooks/use-auth.tsx`, `src/routes/auth.tsx`, `src/lib/login-history.ts`, `src/lib/session-timeout.ts`, `src/lib/device-guard.ts`, `src/lib/device-id.ts`
- **الوصف:** هاتف→بريد مُركّب، أدوار من user_roles، ربط جهاز واحد، انتهاء الجلسة بالخمول

## تكامل Onyx Pro (`onyx`)

- **الملفات:** `src/routes/api/public/onyx.ingest.ts`, `src/lib/onyx-import.ts`, `src/lib/onyx-admin.functions.ts`, `src/routes/admin.onyx.tsx`
- **الوصف:** استقبال بيانات عبر مفتاح API + استيراد ملفات Excel/PDF/CSV

## الذكاء الاصطناعي (`ai`)

- **الملفات:** `src/lib/ai-assistant.functions.ts`, `src/lib/liquidity.functions.ts`, `src/lib/dev-ai.functions.ts`
- **الوصف:** منصة التطوير AI Gateway (Gemini) للمساعد وقرارات السيولة ومنصة المطور

## الإشعارات (`notifications`)

- **الملفات:** `src/routes/admin.notifications.tsx`, `src/routes/_shop.shop.notifications.tsx`, `src/lib/admin-alerts.ts`
- **الوصف:** جدول notifications + Realtime + صوت/إشعار سطح مكتب

## التخزين (`storage`)

- **الملفات:** `src/lib/image-optimize.ts`, `src/components/SmartImage.tsx`
- **الوصف:** رفع صور الأصناف والتصنيفات مع تحويل WebP/AVIF

## محرك الاستيراد الموحّد (`import`)

- **الملفات:** `src/lib/import-upsert.ts`, `src/components/import/ImportRunner.tsx`, `src/routes/admin.import.tsx`, `src/routes/admin.import-logs.tsx`
- **الوصف:** Idempotent upsert + import_jobs/import_job_rows/import_locks/import_snapshots

## التصدير (`export`)

- **الملفات:** `src/lib/order-excel.ts`
- **الوصف:** Excel بصيغة Onyx Pro، CSV و PDF (jspdf) في الإعدادات

## PWA وService Worker (`pwa`)

- **الملفات:** `src/lib/pwa.ts`, `public/sw.js`, `public/manifest.webmanifest`, `src/components/InstallPrompt.tsx`
- **الوصف:** Precache للأصول، تثبيت إجباري بثلاث مراحل

## المزامنة دون اتصال (`sync`)

- **الملفات:** `src/lib/order-outbox.ts`
- **الوصف:** طابور طلبات محلي يُفرَّغ عند عودة الاتصال

## مراقبة الأخطاء (`errors`)

- **الملفات:** `src/lib/error-logger.ts`, `src/lib/error-capture.ts`, `src/lib/منصة التطوير-error-reporting.ts`, `src/routes/admin.errors.tsx`
- **الوصف:** التقاط عام + جدول error_logs

## سجل العمليات (`audit`)

- **الملفات:** `src/lib/audit.ts`, `src/routes/admin.audit.tsx`
- **الوصف:** audit_logs مع old_value/new_value

## الهوية البصرية (`theme`)

- **الملفات:** `src/lib/theme.ts`, `src/routes/admin.appearance.tsx`
- **الوصف:** قوالب ألوان + تخصيص متغيرات CSS من admin_settings

## حراسات الواجهة (`security-guards`)

- **الملفات:** `src/lib/screen-guard.ts`, `src/lib/device-guard.ts`
- **الوصف:** منع الطباعة/اللقطات وربط الجهاز

