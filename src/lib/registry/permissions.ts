/**
 * نظام الصلاحيات المركزي (Permission Architecture)
 * ------------------------------------------------
 * المصدر الوحيد للحقيقة لتعريف الصلاحيات في التطبيق.
 * يُستخدم في: التوجيه (Routing) — القائمة الجانبية (Sidebar) — الأزرار (Buttons)
 * — العمليات (Actions) — وطبقة الخادم (RPC) عبر جدولي
 * `permission_registry` و `role_permissions` في قاعدة البيانات.
 *
 * قاعدة ذهبية: الواجهة تُخفي — والخادم يمنع.
 * إخفاء الأزرار ليس حماية؛ كل عملية حساسة تمر عبر `require_permission()`
 * في قاعدة البيانات أو عبر `requirePermission()` في طبقة الخادم.
 *
 * المرحلة الثالثة: توسعة الصلاحيات إلى مستوى العملية (view/create/edit/delete/
 * export/import/approve/…) دون حذف أي صلاحية أو دور قائم.
 */

import type { AppRole } from "@/hooks/use-auth";

/** العمليات القياسية الموحدة داخل النظام */
export const ACTIONS = [
  "view",
  "create",
  "edit",
  "delete",
  "export",
  "import",
  "sync",
  "approve",
  "reject",
  "manage",
  "run",
  "optimize",
  "rollback",
] as const;
export type ActionKey = (typeof ACTIONS)[number];

/** جميع الصلاحيات المعرفة في النظام بنمط `resource.action` */
export const PERMISSIONS = {
  /* لوحة المعلومات */
  "dashboard.view": "عرض الرئيسية",

  /* الأصناف والتصنيفات والأسعار والمخزون */
  "products.view": "عرض الأصناف",
  "products.create": "إضافة صنف",
  "products.edit": "تعديل صنف",
  "products.delete": "حذف صنف",
  "products.export": "تصدير الأصناف",
  "products.import": "استيراد الأصناف",
  "categories.view": "عرض التصنيفات",
  "categories.create": "إضافة تصنيف",
  "categories.edit": "تعديل تصنيف",
  "categories.delete": "حذف تصنيف",
  "prices.edit": "تعديل الأسعار",
  "stock.edit": "تعديل المخزون",
  "stock.sync": "مزامنة المخزون",
  "stock.rollback": "التراجع عن مزامنة المخزون",
  "offers.manage": "إدارة العروض اليومية",

  /* الطلبات */
  "orders.view": "عرض الطلبات",
  "orders.manage": "إدارة الطلبات (اعتماد/رفض)",
  "orders.approve": "اعتماد طلب",
  "orders.reject": "رفض طلب",
  "orders.edit": "تعديل حالة الطلب",
  "orders.delete": "حذف/أرشفة طلب",
  "orders.export": "تصدير الطلبات",

  /* العملاء والمستخدمون */
  "customers.view": "عرض العملاء",
  "customers.manage": "إدارة العملاء",
  "customers.create": "إنشاء عميل",
  "customers.edit": "تعديل بيانات عميل",
  "customers.approve": "اعتماد حساب عميل",
  "customers.export": "تصدير العملاء",
  "devices.view": "عرض أجهزة العملاء",
  "devices.manage": "إدارة أجهزة العملاء",
  "users.view": "عرض المستخدمين",
  "users.manage": "إدارة المستخدمين والصلاحيات",
  "users.roles.manage": "إسناد الأدوار",
  "invites.view": "عرض روابط الدعوة",
  "invites.manage": "إدارة روابط الدعوة",

  /* التقارير والسجلات */
  "reports.view": "عرض التقارير",
  "reports.export": "تصدير التقارير",
  "notifications.view": "عرض الإشعارات",
  "notifications.create": "إرسال إشعار",
  "audit.view": "عرض سجل العمليات",
  "audit.export": "تصدير سجل العمليات",
  "errors.view": "عرض سجل الأخطاء",
  "errors.manage": "معالجة سجل الأخطاء",
  "health.view": "عرض صحة النظام",
  "architecture.view": "عرض توثيق معمارية النظام",

  /* الاستيراد والوسائط */
  "import.run": "تشغيل الاستيراد",
  "import.rollback": "التراجع عن الاستيراد",
  "import.logs.view": "عرض سجل الاستيراد",
  "images.optimize": "تحسين الصور",

  /* الإعدادات */
  "settings.view": "عرض الإعدادات",
  "settings.manage": "إدارة الإعدادات",
  "appearance.manage": "إدارة مظهر التطبيق",

  /* الذكاء الاصطناعي */
  "ai.view": "عرض لوحة الذكاء الاصطناعي",
  "ai.sync": "مزامنة بيانات الذكاء الاصطناعي",
  "ai.reports.view": "عرض التقارير الذكية",
  "ai.reports.export": "تصدير التقارير الذكية",
  "ai.alerts.manage": "إدارة التنبيهات الذكية",
  "ai.tasks.manage": "إدارة المهام الذكية",
  "ai.assistant.use": "استخدام المساعد الذكي",
  "ai.executive.view": "عرض المؤشرات التنفيذية الذكية",
  "ai.quality.view": "عرض جودة بيانات الذكاء الاصطناعي",
  "ai.sync.preview": "معاينة مزامنة المخزون قبل التطبيق",
  "ai.sync.execute": "تنفيذ مزامنة المخزون بعد الاعتماد",
  "ai.sync.rollback": "التراجع عن مزامنة المخزون",

  /* منصة المطور والتكاملات */
  "devai.view": "منصة مساعد المطور",
  "devai.propose": "اقتراح تعديلات برمجية",
  "devai.approve": "اعتماد تعديلات برمجية",
  "devai.settings.manage": "إعدادات منصة المطور",
  "onyx.manage": "إدارة ربط Onyx",
  "onyx.rotate": "تدوير مفتاح Onyx",
  "onyx.view": "عرض تكامل Onyx",
  "onyx.health.view": "عرض حالة صحة تكامل Onyx",
  "onyx.logs.view": "عرض سجل مزامنة Onyx",
  "onyx.reconcile.view": "عرض تقرير مطابقة Onyx",

  /* المرحلة السابعة — مركز البيانات الموحّد ومنصة الذكاء الاصطناعي */
  "datacenter.view": "عرض مركز البيانات الموحّد",
  "templates.view": "عرض قوالب الاستيراد والتصدير",
  "templates.manage": "إدارة قوالب الاستيراد والتصدير",
  "import.policy.manage": "إدارة سياسات التكرار",
  "import.quality.view": "عرض تقارير جودة البيانات",
  "ai.platform.view": "عرض منصة الذكاء الاصطناعي",
  "ai.prompts.manage": "إدارة مكتبة الأوامر",
  "ai.models.manage": "إدارة النماذج",
  "ai.settings.manage": "إعدادات الذكاء الاصطناعي",
  "ai.audit.view": "سجل تدقيق الذكاء الاصطناعي",
  "ai.insights.view": "التوصيات والتنبؤات الذكية",

  /* محرك التسعير الذكي */
  "pricing.rules.view": "عرض قواعد التسعير",
  "pricing.rules.manage": "إدارة قواعد التسعير",
  "pricing.preview": "معاينة نتائج التسعير",
  "pricing.apply": "اعتماد وتطبيق التسعير",
  "pricing.lock": "قفل/فك قفل السعر اليدوي",
  "pricing.log.view": "عرض سجل تغييرات الأسعار",
} as const;


export type PermissionKey = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as PermissionKey[];

/** الأدوار المعرفة في قاعدة البيانات (app_role) مع وصفها — لا يُحذف أي دور */
export const ROLES: Record<AppRole, { label: string; description: string }> = {
  system_admin: { label: "مدير النظام", description: "صلاحيات كاملة بما فيها إدارة الأدوار الحساسة" },
  admin: { label: "مدير", description: "صلاحيات كاملة على لوحة التحكم" },
  manager: { label: "مشرف", description: "الأصناف والطلبات والتقارير" },
  warehouse: { label: "أمين المخازن", description: "المخزون والأصناف والطلبات (عرض)" },
  accountant: { label: "المحاسب", description: "الطلبات والتقارير والتسعير (معاينة) والتصدير" },
  sales: { label: "المبيعات", description: "الطلبات والعملاء ومتابعة المبيعات" },
  developer: { label: "المبرمج", description: "منصة المطور والسجلات الفنية وصحة النظام" },
  customer_manager: { label: "مسؤول العملاء", description: "العملاء والمستخدمون وأجهزة العملاء" },
  customer: { label: "عميل", description: "بوابة العميل فقط — لا وصول للوحة التحكم" },
};

/**
 * فصل تام: أدوار الموظفين فقط تظهر في شاشة «الموظفون والصلاحيات».
 * فئات العملاء (السعر الأساسي/جملة/تجزئة) ليست أدوارًا ولا تُدار من هنا إطلاقًا.
 */
export const EMPLOYEE_ROLES: readonly AppRole[] = [
  "system_admin",
  "accountant",
  "sales",
  "warehouse",
  "developer",
] as const;

/** أدوار قديمة محفوظة للتوافق فقط — لا تُعرض ضمن مصفوفة الموظفين الجديدة */
export const LEGACY_ROLES: readonly AppRole[] = ["admin", "manager", "customer_manager"] as const;

/** دور العملاء — خارج نطاق صلاحيات الموظفين تمامًا */
export const CUSTOMER_ROLE: AppRole = "customer";

export function isEmployeeRole(role: AppRole): boolean {
  return role !== "customer";
}

/**
 * خريطة الأدوار ← الصلاحيات.
 * تعكس سلوك النظام الحالي حرفيًا وتفصّله إلى عمليات دون توسيع أي وصول:
 * كل صلاحية تفصيلية مُسندة فقط للأدوار التي كانت تملك العملية أصلًا.
 */
export const ROLE_PERMISSIONS: Record<AppRole, readonly PermissionKey[]> = {
  system_admin: ALL_PERMISSIONS,
  admin: ALL_PERMISSIONS,
  manager: [
    "dashboard.view",
    "products.view", "products.create", "products.edit", "products.delete",
    "products.export", "products.import",
    "categories.view", "categories.create", "categories.edit", "categories.delete",
    "offers.manage",
    "orders.view", "orders.manage", "orders.approve", "orders.reject",
    "orders.edit", "orders.export",
    "customers.view",
    "reports.view", "reports.export",
    "notifications.view", "health.view", "images.optimize",
    "datacenter.view", "templates.view", "import.quality.view", "ai.insights.view",
    "pricing.rules.view", "pricing.preview",
  ],
  warehouse: [
    "dashboard.view",
    "products.view", "products.export",
    "categories.view",
    "stock.edit", "stock.sync",
    "orders.view",
    "customers.view",
    "reports.view", "notifications.view", "health.view", "images.optimize",
    "pricing.rules.view",
  ],
  accountant: [
    "dashboard.view",
    "products.view", "products.export",
    "categories.view",
    "orders.view", "orders.export",
    "customers.view", "customers.export",
    "reports.view", "reports.export",
    "notifications.view", "health.view", "images.optimize",
    "pricing.rules.view", "pricing.preview", "pricing.log.view",
  ],
  sales: [
    "dashboard.view",
    "orders.view", "orders.manage", "orders.approve", "orders.reject", "orders.edit",
    "customers.view", "customers.manage", "customers.create", "customers.edit", "customers.approve",
    "products.view", "categories.view",
    "notifications.view", "notifications.create",
    "reports.view",
    "pricing.rules.view", "pricing.preview",
  ],
  developer: [
    "dashboard.view",
    "devai.view", "devai.propose", "devai.settings.manage",
    "architecture.view", "errors.view", "errors.manage",
    "health.view", "audit.view",
    "ai.view",
    "pricing.rules.view", "pricing.log.view",
  ],
  customer_manager: [
    "dashboard.view",
    "customers.view", "customers.manage", "customers.create",
    "customers.edit", "customers.approve", "customers.export",
    "devices.view", "devices.manage",
    "users.view", "users.manage",
  ],
  customer: [],
};

/** مصفوفة الصلاحيات (دور × صلاحية) لأدوار الموظفين — تُستخدم في شاشة الصلاحيات والتوثيق */
export function employeePermissionMatrix(): {
  roles: { role: AppRole; label: string }[];
  rows: { permission: PermissionKey; label: string; allowed: Record<string, boolean> }[];
} {
  const roles = EMPLOYEE_ROLES.map((r) => ({ role: r, label: ROLES[r].label }));
  const rows = ALL_PERMISSIONS.map((p) => ({
    permission: p,
    label: PERMISSIONS[p],
    allowed: Object.fromEntries(
      EMPLOYEE_ROLES.map((r) => [r, (ROLE_PERMISSIONS[r] as readonly PermissionKey[]).includes(p)]),
    ) as Record<string, boolean>,
  }));
  return { roles, rows };
}


/** حساب مجموعة صلاحيات مستخدم من أدواره */
export function permissionsForRoles(roles: readonly AppRole[]): Set<PermissionKey> {
  const set = new Set<PermissionKey>();
  for (const r of roles) for (const p of ROLE_PERMISSIONS[r] ?? []) set.add(p);
  return set;
}

export function roleHasPermission(roles: readonly AppRole[], perm: PermissionKey): boolean {
  return permissionsForRoles(roles).has(perm);
}

/**
 * خريطة المطابقة بين الصلاحية المركزية وآلية التنفيذ النهائية في قاعدة البيانات.
 * تُستخدم في اختبارات التطابق (Registry ↔ RLS) وفي تقرير المعمارية.
 */
export const PERMISSION_ENFORCEMENT: Partial<Record<PermissionKey, string>> = {
  "products.create": "products RLS: can_manage_catalog()",
  "products.edit": "products RLS: can_manage_catalog()",
  "products.delete": "products RLS: can_manage_catalog()",
  "categories.create": "categories RLS: can_manage_catalog()",
  "categories.edit": "categories RLS: can_manage_catalog()",
  "categories.delete": "categories RLS: can_manage_catalog()",
  "prices.edit": "product_prices RLS: can_edit_prices()",
  "stock.edit": "products RLS: can_edit_stock()",
  "stock.sync": "RPC apply_ai_stock_sync(): is_admin_any()",
  "stock.rollback": "RPC rollback_ai_stock_sync(): is_admin_any()",
  "orders.manage": "orders RLS: can_manage_orders()",
  "orders.approve": "orders RLS: can_manage_orders()",
  "orders.reject": "orders RLS: can_manage_orders()",
  "orders.edit": "orders RLS: can_manage_orders()",
  "customers.manage": "profiles RLS + archive_user(): can_manage_customers()",
  "customers.approve": "profiles RLS: can_manage_customers()",
  "devices.manage": "RPC decide_device_request(): is_admin_any() OR can_manage_customers()",
  "users.manage": "user_roles RLS: is_admin_any()",
  "users.roles.manage": "user_roles RLS + guard_system_admin_role()",
  "import.run": "RPC import_upsert_chunk()/import_acquire_lock(): can_run_import()",
  "import.rollback": "import_snapshots RLS: can_run_import()",
  "audit.view": "audit_logs RLS: is_admin_any()",
  "errors.view": "error_logs RLS: is_admin_any()",
  "settings.manage": "admin_settings RLS: is_admin_any()",
  "appearance.manage": "admin_settings RLS: is_admin_any()",
  "onyx.manage": "server fn onyx-admin: require_permission('onyx.manage')",
  "onyx.rotate": "server fn onyx-admin: require_permission('onyx.rotate')",
  "devai.view": "server fn dev-ai: require_permission('devai.view')",
  "devai.approve": "server fn dev-ai: require_permission('devai.approve')",
  "ai.assistant.use": "server fn ai-assistant: require_permission('ai.assistant.use')",
  "customers.create": "server fn admin-create-customer: require_permission('customers.create')",
  "ai.sync.preview": "RPC preview_ai_stock_sync(): is_admin_any() — قراءة فقط بدون كتابة",
  "ai.sync.execute": "RPC apply_ai_stock_sync(): is_admin_any() + لقطة تراجع إلزامية",
  "ai.sync.rollback": "RPC rollback_ai_stock_sync(): is_admin_any()",
  "ai.executive.view": "ai_* RPCs (SECURITY DEFINER) — قراءة تحليلية فقط",
  "ai.quality.view": "ai_sync_batches RLS: is_admin_any()",
  "onyx.view": "onyx_config RLS: is_admin_any()",
  "onyx.health.view": "server fn onyx-admin: require_permission('onyx.health.view')",
  "onyx.logs.view": "onyx_sync_log RLS: is_admin_any() (قراءة فقط)",
  "onyx.reconcile.view": "server fn onyx-admin: require_permission('onyx.reconcile.view')",
};
