/**
 * سجل الوحدات (Module Registry)
 * -----------------------------
 * المصدر المركزي لهيكل لوحة التحكم: المجموعات، ترتيبها، أيقوناتها، وحالة تفعيلها.
 * (المرحلة الثانية: إعادة هيكلة إلى منصة Enterprise B2B / ERP)
 */

import {
  LayoutDashboard, ShoppingCart, Package, Database, Brain, BarChart3, ShieldCheck, Settings, Wrench,
  type LucideIcon,
} from "lucide-react";

export type ModuleId =
  | "dashboard" | "sales" | "inventory" | "data"
  | "ai" | "reports" | "users" | "settings" | "developer";

import type { ProductScope } from "./products";

export interface ModuleDef {
  id: ModuleId;
  name: string;
  description: string;
  baseRoute: string;
  icon: LucideIcon;
  order: number;
  enabled: boolean;
  /** المنتج المالك للوحدة ضمن Program 1 (أو shared للنواة المشتركة). */
  product: ProductScope;
}

export const MODULES: ModuleDef[] = [
  { id: "dashboard", name: "لوحة المعلومات", description: "المؤشرات التنفيذية وصحة النظام", baseRoute: "/admin", icon: LayoutDashboard, order: 1, enabled: true, product: "shared" },
  { id: "sales", name: "المبيعات والعملاء", description: "الطلبات والعملاء وأجهزتهم", baseRoute: "/admin/orders", icon: ShoppingCart, order: 2, enabled: true, product: "orders" },
  { id: "inventory", name: "الأصناف والمخزون", description: "الأصناف والتصنيفات والأسعار ومزامنة المخزون", baseRoute: "/admin/catalog", icon: Package, order: 3, enabled: true, product: "orders" },
  { id: "data", name: "إدارة البيانات", description: "الاستيراد الموحّد وسجلاته وتحسين الصور", baseRoute: "/admin/import", icon: Database, order: 4, enabled: true, product: "assistant" },
  { id: "ai", name: "الذكاء الاصطناعي", description: "لوحات ومنصة الذكاء الاصطناعي التشغيلية", baseRoute: "/admin/ai", icon: Brain, order: 5, enabled: true, product: "assistant" },
  { id: "reports", name: "التقارير", description: "التقارير التشغيلية والتنفيذية وسجلات النظام", baseRoute: "/admin/reports", icon: BarChart3, order: 6, enabled: true, product: "shared" },
  { id: "users", name: "المستخدمون والأمان", description: "المستخدمون والصلاحيات وروابط الدعوة والتدقيق", baseRoute: "/admin/users", icon: ShieldCheck, order: 7, enabled: true, product: "shared" },
  { id: "settings", name: "الإعدادات والتكاملات", description: "الإعدادات العامة والمظهر وOnyx Pro والتكاملات", baseRoute: "/admin/settings", icon: Settings, order: 8, enabled: true, product: "shared" },
  { id: "developer", name: "أدوات المطور", description: "منصة Developer AI والمقترحات والتدقيق", baseRoute: "/admin/dev-ai", icon: Wrench, order: 9, enabled: true, product: "assistant" },
];

export const MODULE_BY_ID: Record<ModuleId, ModuleDef> = Object.fromEntries(
  MODULES.map((m) => [m.id, m]),
) as Record<ModuleId, ModuleDef>;
