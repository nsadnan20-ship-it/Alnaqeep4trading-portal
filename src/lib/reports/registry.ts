/**
 * سجل التقارير الموحّد — المرحلة السادسة (بند 3)
 * ----------------------------------------------
 * مرجع واحد لكل تقرير في النظام: الاسم، الوصف، مصدر البيانات، الجداول،
 * الفترة، الصلاحية المطلوبة، والقدرات المدعومة (Drill Down / Export / Print).
 *
 * قواعد ملزمة:
 *  - لا يُحذف أي تقرير أو مسار قائم؛ هذا السجل يوثّق ويوحّد فقط.
 *  - كل تقرير له `route` واحد فقط (نقطة عرض موحّدة). إذا ظهر التقرير
 *    داخل وحدة أخرى، تُستخدم إشارة `referencedBy` بدل تكرار التنفيذ.
 *  - `financial: true` لا يُعتمد إلا إذا كانت البيانات مكتملة.
 */
import type { PermissionKey } from "@/lib/registry/permissions";

export type ReportCategory =
  | "operational"
  | "executive"
  | "inventory"
  | "sales"
  | "customers"
  | "ai"
  | "onyx"
  | "system"
  | "audit"
  | "export-center";

export const REPORT_CATEGORY_LABEL: Record<ReportCategory, string> = {
  operational: "التقارير التشغيلية",
  executive: "التقارير التنفيذية",
  inventory: "تقارير المخزون",
  sales: "تقارير المبيعات والطلبات",
  customers: "تقارير العملاء",
  ai: "تقارير الذكاء الاصطناعي",
  onyx: "تقارير Onyx والمزامنة",
  system: "تقارير النظام",
  audit: "تقارير التدقيق والأخطاء",
  "export-center": "مركز التصدير",
};

export const REPORT_CATEGORY_ORDER: ReportCategory[] = [
  "operational",
  "executive",
  "inventory",
  "sales",
  "customers",
  "ai",
  "onyx",
  "system",
  "audit",
  "export-center",
];

export interface ReportDef {
  id: string;
  name: string;
  description: string;
  category: ReportCategory;
  /** نقطة العرض الموحّدة للتقرير */
  route: string;
  /** الصلاحية المطلوبة لرؤية التقرير */
  permission: PermissionKey;
  /** صلاحية التصدير (إن اختلفت) */
  exportPermission?: PermissionKey;
  /** مصدر البيانات المقروء */
  source: string;
  /** جداول قاعدة البيانات */
  tables: string[];
  /** الفترة الافتراضية للتقرير */
  period: string;
  supports: {
    drilldown?: boolean;
    export?: boolean;
    print?: boolean;
  };
  /** تقرير مالي/تنفيذي — يتطلب اكتمال البيانات */
  financial?: boolean;
  /** بيانات التقرير تعتمد على استيراد خارجي قد يتقادم */
  dependsOnImport?: boolean;
  /** وحدات أخرى تعرض ملخصًا من هذا التقرير (بدون تكرار التنفيذ) */
  referencedBy?: string[];
}

export const REPORTS: ReportDef[] = [
  {
    id: "sales.overview",
    name: "تقرير المبيعات والطلبات",
    description: "المبيعات اليومية، أفضل الأصناف، أفضل العملاء، والتوزيع حسب الفئة.",
    category: "sales",
    route: "/admin/reports",
    permission: "reports.view",
    exportPermission: "reports.export",
    source: "قاعدة البيانات (طلبات معتمدة)",
    tables: ["orders", "order_items", "profiles"],
    period: "آخر 30 يومًا (قابلة للتغيير)",
    supports: { drilldown: true, export: true, print: true },
    financial: true,
    referencedBy: ["/admin", "/admin/orders"],
  },
  {
    id: "orders.operational",
    name: "تقرير الطلبات التشغيلي",
    description: "حالة الطلبات ومراحلها ومدة المعالجة.",
    category: "operational",
    route: "/admin/orders",
    permission: "orders.view",
    exportPermission: "orders.export",
    source: "قاعدة البيانات",
    tables: ["orders", "order_status_history"],
    period: "حسب الفلتر",
    supports: { drilldown: true, export: true, print: true },
  },
  {
    id: "customers.overview",
    name: "تقرير العملاء",
    description: "حسابات العملاء وحالتها ونشاط الشراء.",
    category: "customers",
    route: "/admin/customers",
    permission: "customers.view",
    exportPermission: "customers.export",
    source: "قاعدة البيانات",
    tables: ["profiles", "orders"],
    period: "كل الفترات",
    supports: { drilldown: true, export: true, print: true },
  },
  {
    id: "inventory.catalog",
    name: "تقرير الأصناف والمخزون",
    description: "الأصناف والأسعار ومستويات المخزون وحالة النفاد.",
    category: "inventory",
    route: "/admin/catalog",
    permission: "products.view",
    exportPermission: "products.export",
    source: "قاعدة البيانات",
    tables: ["products", "categories"],
    period: "لحظي",
    supports: { drilldown: true, export: true, print: true },
  },
  {
    id: "ai.executive",
    name: "المؤشرات التنفيذية الذكية",
    description: "تحليل ABC، دوران المخزون، رأس المال المجمّد، وأيام التغطية.",
    category: "executive",
    route: "/admin/ai/executive",
    permission: "ai.executive.view",
    exportPermission: "ai.reports.export",
    source: "لقطات Onyx Pro المستوردة",
    tables: ["ai_stock_snapshot", "ai_item_movements"],
    period: "آخر لقطة مستوردة",
    supports: { drilldown: true, export: true, print: true },
    financial: true,
    dependsOnImport: true,
  },
  {
    id: "ai.reports",
    name: "التقارير الذكية",
    description: "تقارير مولّدة بالذكاء الاصطناعي على بيانات المخزون والحركة.",
    category: "ai",
    route: "/admin/ai/reports",
    permission: "ai.reports.view",
    exportPermission: "ai.reports.export",
    source: "محرك الذكاء الاصطناعي + لقطات Onyx",
    tables: ["ai_reports", "ai_stock_snapshot"],
    period: "حسب التقرير",
    supports: { export: true, print: true },
    dependsOnImport: true,
  },
  {
    id: "onyx.sync",
    name: "تقرير المزامنة والمطابقة",
    description: "صحة تكامل Onyx Pro وتقرير مطابقة المخزون.",
    category: "onyx",
    route: "/admin/onyx",
    permission: "onyx.health.view",
    source: "سجلات المزامنة",
    tables: ["ai_sync_runs", "ai_stock_snapshot", "products"],
    period: "آخر عمليات المزامنة",
    supports: { drilldown: true, export: true },
    dependsOnImport: true,
  },
  {
    id: "system.health",
    name: "تقرير صحة النظام",
    description: "مؤشرات التشغيل وحالة الخدمات والاتصال.",
    category: "system",
    route: "/admin/health",
    permission: "health.view",
    source: "فحوص لحظية",
    tables: ["-"],
    period: "لحظي",
    supports: { export: true },
  },
  {
    id: "audit.log",
    name: "سجل التدقيق",
    description: "كل عمليات المستخدمين الإدارية — سجل غير قابل للتعديل.",
    category: "audit",
    route: "/admin/audit",
    permission: "audit.view",
    exportPermission: "audit.export",
    source: "قاعدة البيانات (append-only)",
    tables: ["audit_logs"],
    period: "حسب الفلتر",
    supports: { drilldown: true, export: true },
  },
  {
    id: "audit.errors",
    name: "سجل الأخطاء",
    description: "الأخطاء المسجّلة مع الخطورة والسياق ومعرّف الارتباط.",
    category: "audit",
    route: "/admin/errors",
    permission: "errors.view",
    source: "قاعدة البيانات",
    tables: ["error_logs"],
    period: "حسب الفلتر",
    supports: { drilldown: true, export: true },
  },
  {
    id: "import.logs",
    name: "سجل الاستيراد",
    description: "مهام الاستيراد وصفوفها ونتائجها وإمكانية التراجع.",
    category: "system",
    route: "/admin/import-logs",
    permission: "import.logs.view",
    source: "محرك الاستيراد الموحّد",
    tables: ["import_jobs", "import_job_rows"],
    period: "حسب الفلتر",
    supports: { drilldown: true, export: true },
  },
];

/** بحث عن تقرير بالمعرّف. */
export function getReport(id: string): ReportDef | undefined {
  return REPORTS.find((r) => r.id === id);
}

/** التقارير مجمّعة حسب التصنيف وبالترتيب المعتمد. */
export function reportsByCategory(): Array<{ category: ReportCategory; label: string; reports: ReportDef[] }> {
  return REPORT_CATEGORY_ORDER.map((category) => ({
    category,
    label: REPORT_CATEGORY_LABEL[category],
    reports: REPORTS.filter((r) => r.category === category),
  })).filter((g) => g.reports.length > 0);
}

/** التحقق من عدم تكرار المعرّفات أو المسارات (يُستخدم في اختبار السلامة). */
export function findDuplicateReports(): { ids: string[]; routes: string[] } {
  const seenId = new Set<string>();
  const seenRoute = new Map<string, string>();
  const ids: string[] = [];
  const routes: string[] = [];
  for (const r of REPORTS) {
    if (seenId.has(r.id)) ids.push(r.id);
    seenId.add(r.id);
    const prev = seenRoute.get(r.route);
    if (prev && prev !== r.id) routes.push(r.route);
    seenRoute.set(r.route, r.id);
  }
  return { ids, routes };
}
