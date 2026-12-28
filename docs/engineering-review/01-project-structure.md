# 01 — هيكل المشروع

> مُستخرج بتاريخ 2026-08-01 23:33 UTC

## شجرة المجلدات (src)

```
src/
  routeTree.gen.ts
  router.tsx
  server.ts
  start.ts
  styles.css
  components/
    AdminGlobalSearch.tsx
    Can.tsx
    Countdown.tsx
    InstallPrompt.tsx
    LiquidityCommandCenter.tsx
    OrderProgress.tsx
    SmartImage.tsx
    import/
      ImportRunner.tsx
    ui/
      accordion.tsx
      alert-dialog.tsx
      alert.tsx
      aspect-ratio.tsx
      avatar.tsx
      badge.tsx
      breadcrumb.tsx
      button.tsx
      calendar.tsx
      card.tsx
      carousel.tsx
      chart.tsx
      checkbox.tsx
      collapsible.tsx
      command.tsx
      context-menu.tsx
      dialog.tsx
      drawer.tsx
      dropdown-menu.tsx
      form.tsx
      hover-card.tsx
      input-otp.tsx
      input.tsx
      label.tsx
      menubar.tsx
      navigation-menu.tsx
      pagination.tsx
      popover.tsx
      progress.tsx
      radio-group.tsx
      resizable.tsx
      scroll-area.tsx
      select.tsx
      separator.tsx
      sheet.tsx
      sidebar.tsx
      skeleton.tsx
      slider.tsx
      sonner.tsx
      switch.tsx
      table.tsx
      tabs.tsx
      textarea.tsx
      toggle-group.tsx
      toggle.tsx
      tooltip.tsx
  hooks/
    use-auth.tsx
    use-cart.tsx
    use-mobile.tsx
    use-permissions.tsx
  integrations/
    supabase/
      auth-attacher.ts
      auth-middleware.ts
      client.server.ts
      client.ts
      types.ts
  lib/
    admin-alerts.ts
    admin-bootstrap.functions.ts
    admin-create-customer.functions.ts
    ai-assistant.functions.ts
    audit.ts
    create-owner-admin.functions.ts
    dev-ai.functions.ts
    device-guard.ts
    device-id.ts
    error-capture.ts
    error-logger.ts
    error-page.ts
    image-optimize.ts
    import-upsert.ts
    liquidity.functions.ts
    login-history.ts
    منصة التطوير-error-reporting.ts
    onyx-admin.functions.ts
    onyx-import.ts
    order-excel.ts
    order-outbox.ts
    pwa.ts
    screen-guard.ts
    session-timeout.ts
    stock-status.ts
    theme.ts
    tiers.ts
    utils.ts
    visibility.ts
    __tests__/
      import-upsert.idempotent.test.ts
    registry/
      docs.ts
      index.ts
      modules.ts
      pages.ts
      permissions.ts
  routes/
    README.md
    __root.tsx
    _shop.shop.cart.tsx
    _shop.shop.category.$id.tsx
    _shop.shop.index.tsx
    _shop.shop.notifications.tsx
    _shop.shop.order.$id.tsx
    _shop.shop.orders.tsx
    _shop.shop.product.$id.tsx
    _shop.shop.profile.tsx
    _shop.shop.search.tsx
    _shop.tsx
    admin.ai.alerts.tsx
    admin.ai.assistant.tsx
    admin.ai.executive.tsx
    admin.ai.index.tsx
    admin.ai.reports.tsx
    admin.ai.stock-sync.tsx
    admin.ai.sync.tsx
    admin.ai.tasks.tsx
    admin.ai.tsx
    admin.appearance.tsx
    admin.architecture.tsx
    admin.audit.tsx
    admin.catalog.tsx
    admin.customers.tsx
    admin.dev-ai.audit.tsx
    admin.dev-ai.index.tsx
    admin.dev-ai.patches.tsx
    admin.dev-ai.settings.tsx
    admin.dev-ai.tsx
    admin.devices.tsx
    admin.errors.tsx
    admin.health.tsx
    admin.images.tsx
    admin.import-logs.tsx
    admin.import.tsx
    admin.index.tsx
    admin.invites.tsx
    admin.notifications.tsx
    admin.onyx.tsx
    admin.order.$id.tsx
    admin.orders.tsx
    admin.reports.tsx
    admin.settings.tsx
    admin.tsx
    admin.users.tsx
    auth.tsx
    bootstrap-admin.tsx
    demo.tsx
    index.tsx
    join.$tier.tsx
    reset-password.tsx
    setup-owner.tsx
    api/
      public/
        onyx.ingest.ts
  types/
    pdfjs.d.ts
```

## وظيفة الملفات الأساسية

| الملف | الوظيفة | الأسطر |
| --- | --- | --- |
| `src/router.tsx` | إنشاء موجّه TanStack و QueryClient | 16 |
| `src/start.ts` | تسجيل middleware الخادم/العميل (إرفاق توكن المصادقة) | 24 |
| `src/server.ts` | نقطة دخول SSR | 61 |
| `src/styles.css` | Tailwind v4 + متغيرات الهوية البصرية | 205 |
| `src/routeTree.gen.ts` | ملف مُولَّد تلقائيًا لشجرة المسارات (لا يُعدَّل) | 1189 |
| `src/routes/__root.tsx` | مسار `(root layout)` (تخطيط: root) | 172 |
| `src/routes/_shop.shop.cart.tsx` | مسار `/shop/cart` (تخطيط: shop) | 230 |
| `src/routes/_shop.shop.category.$id.tsx` | مسار `/shop/category/$id` (تخطيط: shop) | 157 |
| `src/routes/_shop.shop.index.tsx` | مسار `/shop` (تخطيط: shop) | 294 |
| `src/routes/_shop.shop.notifications.tsx` | مسار `/shop/notifications` (تخطيط: shop) | 116 |
| `src/routes/_shop.shop.order.$id.tsx` | مسار `/shop/order/$id` (تخطيط: shop) | 223 |
| `src/routes/_shop.shop.orders.tsx` | مسار `/shop/orders` (تخطيط: shop) | 159 |
| `src/routes/_shop.shop.product.$id.tsx` | مسار `/shop/product/$id` (تخطيط: shop) | 83 |
| `src/routes/_shop.shop.profile.tsx` | مسار `/shop/profile` (تخطيط: shop) | 70 |
| `src/routes/_shop.shop.search.tsx` | مسار `/shop/search` (تخطيط: shop) | 66 |
| `src/routes/_shop.tsx` | مسار `/` (تخطيط: shop) | 250 |
| `src/routes/admin.ai.alerts.tsx` | مسار `/admin/ai/alerts` (تخطيط: admin) | 79 |
| `src/routes/admin.ai.assistant.tsx` | مسار `/admin/ai/assistant` (تخطيط: admin) | 85 |
| `src/routes/admin.ai.executive.tsx` | مسار `/admin/ai/executive` (تخطيط: admin) | 1081 |
| `src/routes/admin.ai.index.tsx` | مسار `/admin/ai` (تخطيط: admin) | 216 |
| `src/routes/admin.ai.reports.tsx` | مسار `/admin/ai/reports` (تخطيط: admin) | 620 |
| `src/routes/admin.ai.stock-sync.tsx` | مسار `/admin/ai/stock-sync` (تخطيط: admin) | 356 |
| `src/routes/admin.ai.sync.tsx` | مسار `/admin/ai/sync` (تخطيط: admin) | 460 |
| `src/routes/admin.ai.tasks.tsx` | مسار `/admin/ai/tasks` (تخطيط: admin) | 89 |
| `src/routes/admin.ai.tsx` | مسار `/admin/ai` (تخطيط: admin) | 69 |
| `src/routes/admin.appearance.tsx` | مسار `/admin/appearance` (تخطيط: admin) | 157 |
| `src/routes/admin.architecture.tsx` | مسار `/admin/architecture` (تخطيط: admin) | 79 |
| `src/routes/admin.audit.tsx` | مسار `/admin/audit` (تخطيط: admin) | 101 |
| `src/routes/admin.catalog.tsx` | مسار `/admin/catalog` (تخطيط: admin) | 1124 |
| `src/routes/admin.customers.tsx` | مسار `/admin/customers` (تخطيط: admin) | 395 |
| `src/routes/admin.dev-ai.audit.tsx` | مسار `/admin/dev-ai/audit` (تخطيط: admin) | 48 |
| `src/routes/admin.dev-ai.index.tsx` | مسار `/admin/dev-ai` (تخطيط: admin) | 210 |
| `src/routes/admin.dev-ai.patches.tsx` | مسار `/admin/dev-ai/patches` (تخطيط: admin) | 235 |
| `src/routes/admin.dev-ai.settings.tsx` | مسار `/admin/dev-ai/settings` (تخطيط: admin) | 107 |
| `src/routes/admin.dev-ai.tsx` | مسار `/admin/dev-ai` (تخطيط: admin) | 70 |
| `src/routes/admin.devices.tsx` | مسار `/admin/devices` (تخطيط: admin) | 192 |
| `src/routes/admin.errors.tsx` | مسار `/admin/errors` (تخطيط: admin) | 135 |
| `src/routes/admin.health.tsx` | مسار `/admin/health` (تخطيط: admin) | 186 |
| `src/routes/admin.images.tsx` | مسار `/admin/images` (تخطيط: admin) | 143 |
| `src/routes/admin.import-logs.tsx` | مسار `/admin/import-logs` (تخطيط: admin) | 239 |
| `src/routes/admin.import.tsx` | مسار `/admin/import` (تخطيط: admin) | 209 |
| `src/routes/admin.index.tsx` | مسار `/admin` (تخطيط: admin) | 70 |
| `src/routes/admin.invites.tsx` | مسار `/admin/invites` (تخطيط: admin) | 52 |
| `src/routes/admin.notifications.tsx` | مسار `/admin/notifications` (تخطيط: admin) | 133 |
| `src/routes/admin.onyx.tsx` | مسار `/admin/onyx` (تخطيط: admin) | 256 |
| `src/routes/admin.order.$id.tsx` | مسار `/admin/order/$id` (تخطيط: admin) | 296 |
| `src/routes/admin.orders.tsx` | مسار `/admin/orders` (تخطيط: admin) | 141 |
| `src/routes/admin.reports.tsx` | مسار `/admin/reports` (تخطيط: admin) | 160 |
| `src/routes/admin.settings.tsx` | مسار `/admin/settings` (تخطيط: admin) | 655 |
| `src/routes/admin.tsx` | مسار `/admin` (تخطيط: admin) | 169 |
| `src/routes/admin.users.tsx` | مسار `/admin/users` (تخطيط: admin) | 232 |
| `src/routes/auth.tsx` | مسار `/auth` (تخطيط: root) | 127 |
| `src/routes/bootstrap-admin.tsx` | مسار `/bootstrap-admin` (تخطيط: root) | 65 |
| `src/routes/demo.tsx` | مسار `/demo` (تخطيط: root) | 346 |
| `src/routes/index.tsx` | مسار `/` (تخطيط: root) | 13 |
| `src/routes/join.$tier.tsx` | مسار `/join/$tier` (تخطيط: root) | 109 |
| `src/routes/reset-password.tsx` | مسار `/reset-password` (تخطيط: root) | 70 |
| `src/routes/setup-owner.tsx` | مسار `/setup-owner` (تخطيط: root) | 40 |
| `src/routes/api/public/onyx.ingest.ts` | مسار `/api/public/onyx/ingest` (تخطيط: api) | 234 |
| `src/lib/admin-alerts.ts` | تنبيهات المدير (صوت/إشعار سطح المكتب) | 71 |
| `src/lib/audit.ts` | كتابة سجل العمليات | 15 |
| `src/lib/device-guard.ts` | التحقق من الجهاز المعتمد | 24 |
| `src/lib/device-id.ts` | بصمة الجهاز | 94 |
| `src/lib/error-capture.ts` | التقاط آخر خطأ | 27 |
| `src/lib/error-logger.ts` | تسجيل الأخطاء في error_logs | 65 |
| `src/lib/error-page.ts` | صفحة خطأ HTML | 30 |
| `src/lib/image-optimize.ts` | تحسين الصور (WebP/AVIF) | 139 |
| `src/lib/import-upsert.ts` | محرك الاستيراد الموحّد | 486 |
| `src/lib/login-history.ts` | تسجيل عمليات الدخول | 34 |
| `src/lib/منصة التطوير-error-reporting.ts` | إبلاغ أخطاء المعاينة | 36 |
| `src/lib/onyx-import.ts` | تحليل ملفات Onyx (Excel/CSV/PDF) | 350 |
| `src/lib/order-excel.ts` | تصدير الطلبات بصيغة Onyx Pro | 125 |
| `src/lib/order-outbox.ts` | طابور الطلبات دون اتصال | 56 |
| `src/lib/pwa.ts` | تسجيل Service Worker والتخزين المسبق | 65 |
| `src/lib/screen-guard.ts` | منع الطباعة/اللقطات | 99 |
| `src/lib/session-timeout.ts` | إنهاء الجلسة عند الخمول | 78 |
| `src/lib/stock-status.ts` | حالة المخزون | 71 |
| `src/lib/theme.ts` | قوالب الألوان وتطبيق الثيم | 179 |
| `src/lib/tiers.ts` | فئات العملاء وتحويل الهاتف | 30 |
| `src/lib/utils.ts` | أدوات مساعدة (cn) | 6 |
| `src/lib/visibility.ts` | قواعد إظهار الأصناف | 56 |
| `src/lib/registry/permissions.ts` | سجل الصلاحيات والأدوار | 128 |
| `src/lib/registry/modules.ts` | سجل الوحدات | 39 |
| `src/lib/registry/pages.ts` | سجل الصفحات | 249 |
| `src/lib/registry/docs.ts` | مولّد التوثيق الذاتي | 119 |
| `src/lib/registry/index.ts` | نقطة تصدير السجل | 8 |

## العلاقات بين الوحدات

- `src/lib/registry/*` ← يقرأ منه `src/hooks/use-permissions.tsx` و`src/components/Can.tsx` و`src/routes/admin.tsx` و`src/routes/admin.architecture.tsx`.
- مسارات `admin.*` تعتمد على `admin.tsx` كتخطيط (Sidebar + حراسة الأدوار).
- مسارات `_shop.shop.*` تعتمد على `_shop.tsx` كتخطيط عميل.
- ملفات `*.functions.ts` هي طبقة الخادم وتُستدعى من مسارات لوحة التحكم عبر `useServerFn`.
- الوصول لقاعدة البيانات من العميل عبر `@/integrations/supabase/client` ومن الخادم عبر `client.server`.

## ملفات بلا مستوردين مباشرين (حسب تحليل الاستيراد الثابت)

- `src/components/Can.tsx` (app-component)
- `src/components/SmartImage.tsx` (app-component)
- `src/components/import/ImportRunner.tsx` (app-component)
- `src/components/ui/accordion.tsx` (ui-primitive (shadcn))
- `src/components/ui/alert-dialog.tsx` (ui-primitive (shadcn))
- `src/components/ui/alert.tsx` (ui-primitive (shadcn))
- `src/components/ui/aspect-ratio.tsx` (ui-primitive (shadcn))
- `src/components/ui/avatar.tsx` (ui-primitive (shadcn))
- `src/components/ui/badge.tsx` (ui-primitive (shadcn))
- `src/components/ui/breadcrumb.tsx` (ui-primitive (shadcn))
- `src/components/ui/calendar.tsx` (ui-primitive (shadcn))
- `src/components/ui/carousel.tsx` (ui-primitive (shadcn))
- `src/components/ui/chart.tsx` (ui-primitive (shadcn))
- `src/components/ui/checkbox.tsx` (ui-primitive (shadcn))
- `src/components/ui/collapsible.tsx` (ui-primitive (shadcn))
- `src/components/ui/context-menu.tsx` (ui-primitive (shadcn))
- `src/components/ui/drawer.tsx` (ui-primitive (shadcn))
- `src/components/ui/dropdown-menu.tsx` (ui-primitive (shadcn))
- `src/components/ui/form.tsx` (ui-primitive (shadcn))
- `src/components/ui/hover-card.tsx` (ui-primitive (shadcn))
- `src/components/ui/input-otp.tsx` (ui-primitive (shadcn))
- `src/components/ui/menubar.tsx` (ui-primitive (shadcn))
- `src/components/ui/navigation-menu.tsx` (ui-primitive (shadcn))
- `src/components/ui/pagination.tsx` (ui-primitive (shadcn))
- `src/components/ui/popover.tsx` (ui-primitive (shadcn))
- `src/components/ui/progress.tsx` (ui-primitive (shadcn))
- `src/components/ui/radio-group.tsx` (ui-primitive (shadcn))
- `src/components/ui/resizable.tsx` (ui-primitive (shadcn))
- `src/components/ui/scroll-area.tsx` (ui-primitive (shadcn))
- `src/components/ui/select.tsx` (ui-primitive (shadcn))
- `src/components/ui/sidebar.tsx` (ui-primitive (shadcn))
- `src/components/ui/slider.tsx` (ui-primitive (shadcn))
- `src/components/ui/sonner.tsx` (ui-primitive (shadcn))
- `src/components/ui/switch.tsx` (ui-primitive (shadcn))
- `src/components/ui/table.tsx` (ui-primitive (shadcn))
- `src/components/ui/tabs.tsx` (ui-primitive (shadcn))
- `src/components/ui/textarea.tsx` (ui-primitive (shadcn))
- `src/components/ui/toggle-group.tsx` (ui-primitive (shadcn))

> ملاحظة: التحليل ثابت (static) ويعتمد على مسارات الاستيراد `@/...` فقط.
