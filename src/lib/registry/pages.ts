/**
 * سجل الصفحات (Page Registry)
 * ---------------------------
 * تعريف موحّد لكل صفحة داخل لوحة التحكم: المسار، الوحدة، الصلاحية،
 * العمليات المتاحة، مصدر البيانات، الجداول، والـ APIs المرتبطة.
 *
 * أي صفحة جديدة تُعرَّف هنا مرة واحدة فقط، فتظهر تلقائيًا في القائمة الجانبية
 * (حسب الصلاحيات) وفي تقرير توثيق النظام.
 *
 * المرحلة الثانية: أعيد توزيع الصفحات على مجموعات ERP دون حذف أي صفحة أو مسار.
 */

import {
  Activity,
  LayoutDashboard, Package, FileSpreadsheet, Image as ImageIcon, ClipboardList, Users,
  Smartphone, UserCog, BarChart3, Bell, Shield, AlertTriangle, HeartPulse, Link2,
  Settings, Palette, Brain, Wrench, Plug, Network, Gauge, ListChecks, MessageSquare,
  RefreshCw, Upload, Database, Cpu, BookOpen, TrendingUp, DollarSign, MonitorSmartphone, History, ShieldCheck, type LucideIcon } from "lucide-react";
import type { ModuleId } from "./modules";
import { MODULE_BY_ID } from "./modules";
import type { ProductScope } from "./products";

import type { PermissionKey, ActionKey } from "./permissions";
import { ROLE_PERMISSIONS } from "./permissions";
import type { AppRole } from "@/hooks/use-auth";

export type BadgeKey = "pendingOrders" | "unreadNotifications" | "deviceRequests";

export interface PageMetadata {
  /** مصدر البيانات الأساسي */
  dataSource?: string;
  /** جداول قاعدة البيانات المستخدمة */
  tables?: string[];
  /** دوال/واجهات الخادم المستخدمة */
  apis?: string[];
  /** المكونات الأساسية */
  components?: string[];
  loadingState?: string;
  errorState?: string;
  emptyState?: string;
}

export interface PageDef {
  id: string;
  name: string;
  route: string;
  module: ModuleId;
  description: string;
  /** الصلاحية المطلوبة لرؤية/دخول الصفحة */
  permission: PermissionKey;
  /** العمليات المتاحة داخل الصفحة */
  actions: ActionKey[];
  icon: LucideIcon;
  /** الظهور في القائمة الجانبية */
  sidebar: boolean;
  order: number;
  exact?: boolean;
  badge?: BadgeKey;
  /** المنتج المالك للصفحة (Program 1). عند الإغفال تُورَّث من الوحدة. */
  product?: ProductScope;
  /** كلمات مفتاحية للبحث الإداري الموحد */
  keywords?: string;
  meta?: PageMetadata;
}

export const PAGES: PageDef[] = [
  /* ───────────── لوحة المعلومات ───────────── */
  {
    id: "dashboard", name: "الرئيسية", route: "/admin", module: "dashboard",
    description: "لوحة تنفيذية: مؤشرات الأداء والطلبات والعملاء والمبيعات والمخزون والتنبيهات",
    permission: "dashboard.view", actions: ["view"], icon: LayoutDashboard,
    sidebar: true, order: 1, exact: true, keywords: "dashboard home kpi الرئيسية",
    meta: {
      dataSource: "Supabase (client)", tables: ["orders", "products", "profiles", "notifications", "ai_alerts"],
      components: ["admin.index.tsx"], loadingState: "هيكل تحميل", errorState: "toast خطأ", emptyState: "بطاقات صفرية",
    },
  },
  {
    // مخفية من لوحة المعلومات لعدم التكرار — موجودة ضمن قسم الذكاء الاصطناعي.
    id: "ai-executive", name: "المؤشرات التنفيذية", route: "/admin/ai/executive", module: "ai", product: "assistant",
    description: "لوحة تحليل تنفيذي وتحليل ABC ورأس المال المجمد",
    permission: "ai.executive.view", actions: ["view", "export"], icon: Gauge,
    sidebar: false, order: 11, keywords: "executive abc bi تنفيذي",
  },

  /* ───────────── المبيعات والعملاء ───────────── */
  {
    id: "orders", name: "الطلبات", route: "/admin/orders", module: "sales",
    description: "متابعة الطلبات عبر مراحلها واعتمادها أو رفضها وتصديرها",
    permission: "orders.view", actions: ["view", "edit", "approve", "reject", "export"], icon: ClipboardList,
    sidebar: true, order: 1, badge: "pendingOrders", keywords: "orders طلبات",
    meta: {
      dataSource: "Supabase + Realtime", tables: ["orders", "order_items", "order_status_history", "notifications"],
      apis: ["rpc:create_order"], components: ["admin.orders.tsx", "OrderProgress", "lib/order-excel.ts"],
    },
  },
  {
    id: "order-detail", name: "تفاصيل الطلب", route: "/admin/order/:id", module: "sales",
    description: "عرض الطلب وتفاصيل الأصناف والفاتورة وتصدير Onyx Pro",
    permission: "orders.view", actions: ["view", "edit", "approve", "reject", "export"], icon: ClipboardList,
    sidebar: false, order: 2,
    meta: { dataSource: "Supabase", tables: ["orders", "order_items", "order_status_history"], components: ["admin.order.$id.tsx"] },
  },
  {
    id: "customers", name: "العملاء", route: "/admin/customers", module: "sales",
    description: "حسابات العملاء واعتمادها وأرشفتها وإنشاء عملاء جدد",
    permission: "customers.view", actions: ["view", "create", "edit", "approve", "reject"], icon: Users,
    sidebar: true, order: 3, keywords: "customers clients عملاء",
    meta: { dataSource: "Supabase", tables: ["profiles", "user_roles", "orders"], apis: ["rpc:archive_user", "rpc:restore_user", "admin-create-customer.functions.ts"] },
  },
  {
    id: "devices", name: "أجهزة العملاء", route: "/admin/devices", module: "sales",
    description: "اعتماد أو رفض طلبات تغيير الجهاز وفك الارتباط",
    permission: "devices.manage", actions: ["view", "approve", "reject", "delete"], icon: Smartphone,
    sidebar: true, order: 4, badge: "deviceRequests", keywords: "devices أجهزة",
    meta: { dataSource: "Supabase", tables: ["device_change_requests", "user_devices"], apis: ["rpc:decide_device_request", "rpc:unbind_user_device"] },
  },

  /* ───────────── الأصناف والمخزون ───────────── */
  {
    id: "catalog", name: "إدارة الأصناف", route: "/admin/catalog", module: "inventory",
    description: "الأصناف والتصنيفات الرئيسية والفرعية والأسعار والمخزون والصور",
    permission: "products.view", actions: ["view", "create", "edit", "delete", "export", "import"], icon: Package,
    sidebar: true, order: 1, keywords: "products catalog categories prices منتجات تصنيفات أسعار",
    meta: {
      dataSource: "Supabase (client)", tables: ["products", "categories", "product_prices"],
      apis: ["storage:product-images"], components: ["admin.catalog.tsx", "SmartImage"],
      loadingState: "جارٍ التحميل", errorState: "toast خطأ", emptyState: "لا توجد أصناف",
    },
  },
  {
    id: "pricing", name: "محرك التسعير الذكي", route: "/admin/pricing", module: "inventory",
    description: "قواعد التسعير حسب الصنف والوحدة والمجموعة والافتراضي انطلاقًا من السعر الأساسي لمستويات الجملة والتجزئة، مع المعاينة والاعتماد وقفل السعر اليدوي وسجل التغييرات",
    permission: "pricing.rules.view", actions: ["view", "create", "edit", "delete", "approve"], icon: DollarSign,
    sidebar: true, order: 2, keywords: "pricing rules تسعير أسعار قواعد قفل سجل",
    meta: {
      dataSource: "Supabase (client)", tables: ["pricing_rules", "product_prices", "price_change_log", "products", "categories"],
      components: ["admin.pricing.tsx", "lib/pricing/engine.ts"],
      loadingState: "جارٍ التحميل", errorState: "toast خطأ", emptyState: "لا توجد قواعد بعد",
    },
  },
  {
    id: "ai-stock-sync", name: "مزامنة المخزون", route: "/admin/ai/stock-sync", module: "inventory", product: "assistant",
    description: "معاينة وتطبيق مزامنة المخزون مع إمكانية التراجع",
    permission: "ai.sync.preview", actions: ["view", "import", "export"], icon: RefreshCw,
    sidebar: true, order: 2, keywords: "stock sync مخزون مطابقة",
  },

  /* ───────────── إدارة البيانات ───────────── */
  {
    id: "import", name: "محرك الاستيراد الذكي", route: "/admin/import", module: "data", product: "shared",
    description: "المسار الوحيد للاستيراد: ملفات تعريف لكل نوع بيانات، مرادفات الأعمدة، تحقق وقواعد عمل، معالجة مجزّأة مع شريط تقدّم، ومعرّف دفعة قابل للتراجع",
    permission: "import.run", actions: ["view", "import", "run"], icon: FileSpreadsheet,
    // مخفي من القائمة الجانبية بطلب الإدارة — يبقى المسار فعّالًا للربط الداخلي.
    sidebar: false, order: 1, keywords: "import excel csv استيراد محرك دفعة تراجع",
    meta: {
      dataSource: "ملفات Excel/CSV/PDF", tables: ["import_jobs", "import_job_rows", "import_locks", "import_snapshots", "products", "categories", "product_prices"],
      apis: ["rpc:import_upsert_chunk", "rpc:import_acquire_lock", "rpc:import_job_finalize"],
      components: ["components/import/ImportRunner.tsx", "lib/import-upsert.ts"],
    },
  },
  {
    id: "import-logs", name: "سجل الاستيراد", route: "/admin/import-logs", module: "data", product: "shared",
    description: "سجل مهام الاستيراد ونتائجها والصفوف المرفوضة مع التراجع عن آخر دفعة",
    permission: "import.logs.view", actions: ["view", "export"], icon: FileSpreadsheet,
    sidebar: true, order: 2, keywords: "import logs سجل الاستيراد تراجع batch",
    meta: { dataSource: "Supabase", tables: ["import_jobs", "import_job_rows", "import_snapshots"] },
  },

  {
    id: "ai-sync", name: "مزامنة أونكس برو", route: "/admin/ai/sync", module: "data", product: "assistant",
    description: "استيراد ملفات أونكس برو إلى جداول الذكاء الاصطناعي",
    permission: "ai.sync", actions: ["view", "import", "export"], icon: Upload,
    sidebar: true, order: 3, keywords: "onyx sync import أونكس",
  },
  {
    id: "finance-data", name: "مركز البيانات المالي", route: "/admin/finance-data", module: "data", product: "assistant",
    description: "دورة حياة الملفات المالية: ديون العملاء، التزامات الموردين، البنوك والصرافون",
    permission: "ai.sync", actions: ["view", "import", "export", "delete"], icon: Upload,
    sidebar: true, order: 4, keywords: "financial مالي ديون مستحقات صرافين بنوك سيولة",
    meta: {
      dataSource: "ملفات Excel/PDF مالية",
      tables: ["financial_data_files", "ai_customer_receivables_snapshot", "ai_supplier_obligations_snapshot", "ai_cashiers_snapshot"],
    },
  },

  {
    id: "images", name: "تحسين الصور", route: "/admin/images", module: "data", product: "shared",
    description: "تحويل وضغط صور الأصناف تلقائيًا (WebP/AVIF)",
    permission: "images.optimize", actions: ["view", "run", "optimize"], icon: ImageIcon,
    sidebar: true, order: 4, keywords: "images webp صور",
    meta: { dataSource: "Supabase Storage", tables: ["products", "categories"], apis: ["storage:product-images"], components: ["lib/image-optimize.ts"] },
  },
  {
    id: "engines", name: "لوحة إدارة المحركات", route: "/admin/engines", module: "data", product: "shared",
    description: "حالة محرك الاستيراد الذكي ومحرك التسعير الذكي ومنصة الذكاء الاصطناعي في شاشة واحدة",
    permission: "settings.view", actions: ["view"], icon: Cpu,
    sidebar: true, order: 5, keywords: "engines محركات استيراد تسعير ذكاء لوحة",
    meta: {
      dataSource: "Supabase", tables: ["import_jobs", "pricing_rules", "product_prices", "price_change_log", "ai_sync_batches", "ai_alerts"],
      components: ["routes/admin.engines.tsx"],
    },
  },
  {
    id: "workspace", name: "مساحة عمل المدير", route: "/admin/workspace", module: "sales", product: "shared",
    description: "معاينة واجهة العميل مباشرة داخل لوحة التحكم للمتابعة والمراجعة",
    permission: "orders.view", actions: ["view"], icon: MonitorSmartphone,
    sidebar: true, order: 9, keywords: "workspace مساحة عمل معاينة واجهة العميل",
    meta: { dataSource: "واجهة العميل الداخلية", components: ["routes/admin.workspace.tsx"] },
  },



  {
    id: "data-center", name: "مستشار التقارير والبيانات", route: "/admin/data-center", module: "data", product: "assistant",
    description: "مستشار موحّد للاستيراد والتحقق والمعاينة والتقارير والقوالب وسياسات التكرار وجودة البيانات",
    permission: "datacenter.view", actions: ["view", "import", "export", "run", "manage"], icon: Database,
    sidebar: true, order: 0, keywords: "report advisor data center import export templates مستشار التقارير مركز البيانات قوالب",
    meta: {
      dataSource: "ملفات Excel/CSV + platform_templates",
      tables: ["platform_templates", "import_jobs", "import_job_rows", "import_locks"],
      apis: ["lib/platform/import.service.ts", "lib/platform/export.service.ts", "rpc:import_upsert_chunk"],
      components: ["lib/platform/sandbox.ts", "lib/platform/templates.ts", "lib/platform/security.ts"],
    },
  },

  /* ───────────── الذكاء الاصطناعي ───────────── */
  {
    id: "ai", name: "لوحة الذكاء", route: "/admin/ai", module: "ai",
    description: "لوحة الذكاء الاصطناعي: تقارير، تنبيهات، مهام، مساعد، سيولة",
    permission: "ai.view", actions: ["view", "sync", "export"], icon: Brain,
    sidebar: true, order: 1, exact: true, keywords: "ai ذكاء",
    meta: {
      dataSource: "جداول ai_* + محرك الذكاء الداخلي",
      tables: ["ai_sync_batches", "ai_products_snapshot", "ai_stock_snapshot", "ai_sales_snapshot", "ai_purchases_snapshot", "ai_stock_movements_snapshot", "ai_supplier_obligations_snapshot", "ai_customer_receivables_snapshot", "ai_cashiers_snapshot", "ai_alerts", "ai_tasks", "ai_assistant_messages"],
      apis: ["ai-assistant.functions.ts", "liquidity.functions.ts", "rpc:ai_liquidity_kpis", "rpc:ai_inventory_turnover"],
      components: ["LiquidityCommandCenter"],
    },
  },
  {
    id: "ai-reports", name: "التقارير الذكية", route: "/admin/ai/reports", module: "ai",
    description: "تقارير تحليلية وجداول تفاعلية قابلة للتصدير",
    permission: "ai.view", actions: ["view", "export"], icon: BarChart3,
    sidebar: true, order: 2, keywords: "ai reports تقارير ذكية",
  },
  {
    id: "ai-alerts", name: "التنبيهات", route: "/admin/ai/alerts", module: "ai",
    description: "تنبيهات المخزون والسيولة والانحرافات",
    permission: "ai.view", actions: ["view", "edit"], icon: Bell,
    sidebar: true, order: 3, keywords: "alerts تنبيهات",
  },
  {
    id: "ai-tasks", name: "المهام", route: "/admin/ai/tasks", module: "ai",
    description: "مهام مقترحة ومتابعة تنفيذها",
    permission: "ai.view", actions: ["view", "create", "edit", "delete"], icon: ListChecks,
    sidebar: true, order: 4, keywords: "tasks مهام",
  },
  {
    id: "ai-assistant", name: "المساعد الذكي", route: "/admin/ai/assistant", module: "ai",
    description: "محادثة تحليلية مبنية على بيانات النظام",
    permission: "ai.view", actions: ["view", "create"], icon: MessageSquare,
    sidebar: true, order: 5, keywords: "assistant مساعد",
  },
  {
    id: "ai-governance", name: "حوكمة الذكاء", route: "/admin/ai/governance", module: "ai",
    description: "سقوف الاستهلاك، دفتر التكاليف، بطاقات التوصيات، وسياسة توجيه البيانات",
    permission: "ai.view", actions: ["view", "edit"], icon: ShieldCheck,
    sidebar: true, order: 6, keywords: "governance quota ledger حوكمة سقوف تكلفة",
  },


  {
    id: "ai-insights", name: "التوصيات والتنبؤات", route: "/admin/ai/insights", module: "ai",
    description: "محرك التوصيات ومحرك التنبؤ بالطلب والتغطية",
    permission: "ai.insights.view", actions: ["view", "export"], icon: TrendingUp,
    sidebar: true, order: 6, keywords: "recommendations predictions توصيات تنبؤ",
  },
  {
    id: "ai-prompts", name: "مكتبة الأوامر", route: "/admin/ai/prompts", module: "ai",
    description: "مكتبة الأوامر الجاهزة للمساعد والتقارير الذكية",
    permission: "ai.prompts.manage", actions: ["view", "create", "edit", "delete"], icon: BookOpen,
    sidebar: true, order: 7, keywords: "prompts أوامر مكتبة",
  },
  {
    id: "ai-models", name: "إدارة النماذج", route: "/admin/ai/models", module: "ai",
    description: "اختيار النموذج الافتراضي والبديل وحدود الاستهلاك",
    permission: "ai.models.manage", actions: ["view", "edit"], icon: Cpu,
    sidebar: true, order: 8, keywords: "models نماذج",
  },
  {
    id: "ai-settings", name: "إعدادات الذكاء", route: "/admin/ai/settings", module: "ai",
    description: "إعدادات منصة الذكاء الاصطناعي كإعداد نظام مركزي",
    permission: "ai.settings.manage", actions: ["view", "edit"], icon: Settings,
    sidebar: true, order: 9, keywords: "ai settings إعدادات الذكاء",
  },
  {
    id: "ai-audit", name: "تدقيق الذكاء", route: "/admin/ai/audit", module: "ai",
    description: "سجل مستقل لعمليات منصة الذكاء الاصطناعي",
    permission: "ai.audit.view", actions: ["view", "export"], icon: Shield,
    sidebar: true, order: 10, keywords: "ai audit تدقيق",
  },

  /* ───────────── التقارير ───────────── */
  {
    id: "health", name: "صحة النظام", route: "/admin/health", module: "reports",
    description: "فحوصات سلامة البيانات والبنية",
    permission: "health.view", actions: ["view", "run"], icon: HeartPulse,
    sidebar: true, order: 6, keywords: "health صحة",
    meta: { dataSource: "Supabase RPC", apis: ["rpc:system_health_check", "rpc:heal_missing_profiles"] },
  },
  {
    id: "restore", name: "استعادة النظام", route: "/admin/restore", module: "settings",
    description: "نقاط استعادة قبل التحديثات الكبيرة والرجوع إليها",
    permission: "settings.manage", actions: ["view", "create", "rollback", "delete"], icon: History,
    sidebar: true, order: 9, keywords: "restore rollback استعادة نسخة تراجع",
    meta: { dataSource: "Supabase RPC", tables: ["system_restore_points"], apis: ["rpc:create_restore_point", "rpc:restore_system_point", "rpc:delete_restore_point"] },
  },
  {
    id: "reports", name: "التقارير التشغيلية", route: "/admin/reports", module: "reports", product: "orders",
    description: "تقارير المبيعات والطلبات والعملاء والأصناف",
    permission: "reports.view", actions: ["view", "export"], icon: BarChart3,
    sidebar: true, order: 1, keywords: "reports تقارير",
    meta: { dataSource: "Supabase", tables: ["orders", "order_items", "products", "profiles"] },
  },
  {
    id: "architecture", name: "معمارية وشجرة النظام", route: "/admin/architecture", module: "reports",
    description: "توثيق تلقائي لهيكل النظام: الوحدات، الصفحات، الصلاحيات، الأدوار، الجداول والتكاملات",
    permission: "settings.manage", actions: ["view", "export"], icon: Network,
    sidebar: true, order: 2, keywords: "architecture معمارية توثيق",
    meta: { dataSource: "سجل النظام داخل الكود", components: ["lib/registry/*", "admin.architecture.tsx"] },
  },
  {
    id: "notifications", name: "مراسلة العملاء", route: "/admin/notifications", module: "reports",
    description: "إرسال الرسائل والإشعارات للعملاء ومتابعتها",
    permission: "notifications.view", actions: ["view", "create", "edit"], icon: Bell,
    sidebar: true, order: 3, badge: "unreadNotifications", keywords: "notifications إشعارات",
    meta: { dataSource: "Supabase + Realtime", tables: ["notifications"] },
  },
  {
    id: "audit", name: "سجل العمليات", route: "/admin/audit", module: "reports",
    description: "سجل تدقيق كامل للتغييرات الحساسة",
    permission: "audit.view", actions: ["view", "export"], icon: Shield,
    sidebar: true, order: 4, keywords: "audit تدقيق سجل",
    meta: { dataSource: "Supabase", tables: ["audit_logs"], components: ["lib/audit.ts"] },
  },
  {
    id: "errors", name: "سجل الأخطاء", route: "/admin/errors", module: "reports",
    description: "مراقبة أخطاء الواجهة والخادم ومعالجتها",
    permission: "errors.view", actions: ["view", "edit", "delete"], icon: AlertTriangle,
    sidebar: true, order: 5, keywords: "errors أخطاء",
    meta: { dataSource: "Supabase", tables: ["error_logs"], components: ["lib/error-logger.ts", "lib/error-capture.ts"] },
  },

  {
    id: "queues", name: "الأحداث والطوابير", route: "/admin/queues", module: "reports",
    description: "مراقبة صندوق الأحداث الموحد والطوابير المتخصصة وصندوق الرسائل الميتة",
    permission: "errors.view", actions: ["view"], icon: Activity,
    sidebar: true, order: 6, keywords: "outbox queues events طوابير أحداث",
    meta: { dataSource: "Supabase RPC", tables: ["outbox_events", "outbox_consumptions"], apis: ["rpc:outbox_stats", "rpc:outbox_recover_stuck"], components: ["lib/platform/outbox.ts", "lib/platform/queues.ts"] },
  },

  /* ───────────── المستخدمون والأمان ───────────── */
  {
    id: "users", name: "الموظفون والصلاحيات", route: "/admin/users", module: "users",
    description: "إدارة أدوار الفريق والصلاحيات",
    permission: "users.manage", actions: ["view", "create", "edit", "delete"], icon: UserCog,
    sidebar: true, order: 1, keywords: "users roles permissions rbac صلاحيات",
    meta: { dataSource: "Supabase", tables: ["profiles", "user_roles"], apis: ["rpc:has_role", "rpc:is_admin_any"] },
  },
  {
    id: "invites", name: "روابط الدعوة", route: "/admin/invites", module: "users",
    description: "روابط تسجيل العملاء حسب الفئة",
    permission: "invites.manage", actions: ["view", "create"], icon: Link2,
    sidebar: false, order: 2, keywords: "invites دعوة",
    meta: { dataSource: "ثابت + إعدادات", tables: ["admin_settings"] },
  },

  /* ───────────── الإعدادات والتكاملات ───────────── */
  {
    id: "settings", name: "الإعدادات العامة", route: "/admin/settings", module: "settings",
    description: "إعدادات المتجر والعملة والواتساب والتنبيهات",
    permission: "settings.manage", actions: ["view", "edit", "export"], icon: Settings,
    sidebar: true, order: 1, keywords: "settings إعدادات",
    meta: { dataSource: "Supabase", tables: ["admin_settings"] },
  },
  {
    id: "appearance", name: "المظهر", route: "/admin/appearance", module: "settings",
    description: "قوالب الألوان والهوية البصرية",
    permission: "appearance.manage", actions: ["view", "edit"], icon: Palette,
    sidebar: true, order: 2, keywords: "appearance theme مظهر ألوان",
    meta: { dataSource: "Supabase", tables: ["admin_settings"], components: ["lib/theme.ts"] },
  },
  {
    id: "onyx", name: "Onyx Pro", route: "/admin/onyx", module: "settings", product: "assistant",
    description: "إعداد التكامل مع Onyx Pro ومتابعة سجل المزامنة",
    permission: "onyx.view", actions: ["view", "edit", "sync"], icon: Plug,
    sidebar: true, order: 3, keywords: "onyx تكامل",
    meta: { dataSource: "Onyx Pro", tables: ["onyx_config", "onyx_sync_log"], apis: ["onyx-admin.functions.ts", "/api/public/onyx"] },
  },

  /* ───────────── أدوات المطور ───────────── */
  {
    id: "dev-ai", name: "Developer AI", route: "/admin/dev-ai", module: "developer",
    description: "منصة الذكاء الاصطناعي للمطور: مقترحات تعديل، فحص أمان، PRs",
    permission: "devai.view", actions: ["view", "create", "approve", "reject"], icon: Wrench,
    sidebar: true, order: 1, exact: true, keywords: "dev ai مطور",
    meta: { dataSource: "Supabase + GitHub", tables: ["dev_ai_conversations", "dev_ai_messages", "dev_ai_patches", "dev_ai_settings", "dev_ai_audit"], apis: ["dev-ai.functions.ts"] },
  },
  {
    id: "dev-ai-patches", name: "Patches", route: "/admin/dev-ai/patches", module: "developer",
    description: "مراجعة واعتماد مقترحات مساعد المطور",
    permission: "devai.view", actions: ["view", "approve", "reject"], icon: Wrench,
    sidebar: true, order: 2, keywords: "patches مقترحات",
  },
  {
    id: "dev-ai-audit", name: "Audit", route: "/admin/dev-ai/audit", module: "developer",
    description: "سجل تدقيق كامل لعمليات مساعد المطور",
    permission: "devai.view", actions: ["view", "export"], icon: Shield,
    sidebar: true, order: 3, keywords: "dev audit",
  },
  {
    id: "dev-ai-settings", name: "إعدادات المطور", route: "/admin/dev-ai/settings", module: "developer",
    description: "ربط GitHub وسياسات الاعتماد والاختبارات — GitHub والتكاملات",
    permission: "devai.view", actions: ["view", "edit"], icon: Settings,
    sidebar: true, order: 4, keywords: "github integrations إعدادات المطور",
  },
];


export const SIDEBAR_PAGES = PAGES.filter((p) => p.sidebar).sort((a, b) => a.order - b.order);

export function pageByRoute(route: string): PageDef | undefined {
  return PAGES.find((p) => p.route === route);
}

export function pagesForModule(module: ModuleId): PageDef[] {
  return PAGES.filter((p) => p.module === module).sort((a, b) => a.order - b.order);
}

/** أفضل تطابق لمسار فعلي (للاستخدام في مسار التنقل Breadcrumb) */
export function matchPage(pathname: string): PageDef | undefined {
  const exact = PAGES.find((p) => p.route === pathname);
  if (exact) return exact;
  const candidates = PAGES.filter((p) => !p.exact && pathname.startsWith(p.route + "/"));
  return candidates.sort((a, b) => b.route.length - a.route.length)[0];
}

/** الأدوار المسموح لها بصفحة معينة (مشتقة من خريطة الصلاحيات) */
export function rolesForPage(page: PageDef): AppRole[] {
  return (Object.keys(ROLE_PERMISSIONS) as AppRole[]).filter((r) =>
    ROLE_PERMISSIONS[r].includes(page.permission),
  );
}

/** المنتج الفعّال لصفحة ما (يرث من الوحدة عند عدم التحديد). */
export function pageProduct(page: PageDef): ProductScope {
  return page.product ?? MODULE_BY_ID[page.module].product;
}
