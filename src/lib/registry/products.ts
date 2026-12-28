/**
 * سجل المنتجات (Product Registry) — Program 1: Enterprise Product Split
 * ---------------------------------------------------------------------
 * مصدر واحد للحقيقة لفصل المنصة إلى منتجين مستقلين قابلين للنشر:
 *   1) Al-Amri Orders          — بوابة العملاء والطلبات والأصناف والأسعار والتقارير التشغيلية.
 *   2) Smart Merchant Assistant — الذكاء الاصطناعي والتحليل التنفيذي ومركز البيانات وOnyx.
 *
 * كل ما هو مشترك (المصادقة، الصلاحيات، السجل، DAL، الأمان، التدقيق، الأخطاء،
 * المكوّنات، الثيم، الأدوات، عقود الـ API) ينتمي إلى `shared` ويُستهلك من
 * النواة المشتركة `@/core` — ولا يتكرر داخل أي منتج.
 *
 * وضع التشغيل يُحدَّد وقت البناء عبر `VITE_PRODUCT`:
 *   VITE_PRODUCT=orders    → Al-Amri Orders فقط
 *   VITE_PRODUCT=assistant → Smart Merchant Assistant فقط
 *   (غير محدد)             → suite: الاثنان معًا (وضع التوافق للنشر الحالي)
 */

export type ProductId = "orders" | "assistant";
/** نطاق الانتماء: منتج محدد أو نواة مشتركة. */
export type ProductScope = ProductId | "shared";
/** وضع التشغيل الحالي للحزمة المبنية. */
export type ProductMode = ProductId | "suite";

export interface ProductDef {
  id: ProductId;
  /** الاسم التجاري */
  name: string;
  nameAr: string;
  version: string;
  description: string;
  /** المسار الافتراضي بعد تسجيل الدخول للطاقم */
  homeRoute: string;
  /** أوامر البناء والنشر المستقلة */
  buildCommand: string;
  envFlag: string;
}

/**
 * التطبيق الموحّد: «بوابة العامري الذكية».
 * لم تعد المنصة منتجَين تجاريين منفصلين — بل تطبيق واحد بنطاقين داخليين
 * (نطاق الطلبات ونطاق الذكاء) يُستخدمان للتنظيم والصلاحيات فقط.
 */
export const SUITE = {
  id: "al-amri-smart-portal",
  name: "Al-Amri Smart Portal",
  nameAr: "بوابة العامري الذكية",
  version: "2.0.0",
  homeRoute: "/admin",
} as const;

export const PRODUCTS: ProductDef[] = [
  {
    id: "orders",
    name: "Al-Amri Orders",
    nameAr: "نطاق الطلبات والعملاء",
    version: "1.0.0",
    description:
      "الطلبات والأصناف والأسعار والعروض والعملاء والتقارير التشغيلية وإدارة مستخدمي النظام — داخل بوابة العامري الذكية.",
    homeRoute: "/admin",
    buildCommand: "bun run build:orders",
    envFlag: "VITE_PRODUCT=orders",
  },
  {
    id: "assistant",
    name: "Al-Amri Intelligence",
    nameAr: "نطاق الذكاء الاصطناعي",
    version: "1.0.0",
    description:
      "الذكاء الاصطناعي المرتبط بالطلبات والمخزون والأسعار والعملاء: التحليل التنفيذي، التنبؤات، التوصيات، ومركز البيانات الداخلي.",
    homeRoute: "/admin/ai",
    buildCommand: "bun run build:assistant",
    envFlag: "VITE_PRODUCT=assistant",
  },
];

export const PRODUCT_BY_ID: Record<ProductId, ProductDef> = Object.fromEntries(
  PRODUCTS.map((p) => [p.id, p]),
) as Record<ProductId, ProductDef>;

/** يقرأ وضع المنتج من بيئة البناء (آمن أثناء SSR والاختبارات). */
export function resolveProductMode(raw?: string | null): ProductMode {
  const v = (raw ?? "").trim().toLowerCase();
  if (v === "orders" || v === "assistant") return v;
  return "suite";
}

let cachedMode: ProductMode | null = null;

/** وضع المنتج الفعّال للحزمة الحالية. */
export function activeProductMode(): ProductMode {
  if (cachedMode) return cachedMode;
  // تطبيق واحد موحّد: تظل أوضاع البناء المستقلة متاحة للاختبارات فقط،
  // أما التشغيل الافتراضي فهو «بوابة العامري الذكية» كاملة.
  // وصول ثابت (وليس ديناميكيًا) حتى يعمل التصيير الخادمي دون أخطاء.
  cachedMode = resolveProductMode(import.meta.env.VITE_PRODUCT as string | undefined);
  return cachedMode;
}

/** للاختبارات فقط: يفرض وضع منتج معيّن. */
export function __setProductModeForTests(mode: ProductMode | null) {
  cachedMode = mode;
}

/** هل ينتمي هذا النطاق إلى الحزمة الحالية؟ */
export function isScopeActive(scope: ProductScope, mode: ProductMode = activeProductMode()): boolean {
  if (scope === "shared") return true;
  if (mode === "suite") return true;
  return scope === mode;
}
