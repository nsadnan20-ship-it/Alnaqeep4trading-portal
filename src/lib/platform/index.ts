/**
 * منصة الاستيراد/التصدير الموحّدة — نقطة الدخول الوحيدة.
 *
 *   import { parseImportFile, validateImport, applyImport, runUnifiedExport } from "@/lib/platform";
 */
export * from "./security";
export * from "./quality";
export * from "./templates";
export * from "./sandbox";
export * from "./import.service";
export { validateImport, reportAdvisorForImport, assertReportAdvisorSafe } from "./guarded-import";
export * from "./export.service";
export * from "./sheets";
export * from "./fields";
export * from "./readers";
export * from "./mapping-memory";
export * from "./preview";
export * from "./report-advisor-preflight";
export * from "./ssot";
export * from "./stock-reconcile";
