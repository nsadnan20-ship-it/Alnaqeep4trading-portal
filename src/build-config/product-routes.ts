/**
 * حدود المسارات لكل منتج (مشتركة بين vite.config.ts وإعدادات apps/*).
 * يجب أن تبقى الأنماط مطابقة حرفيًا لما في vite.config.ts.
 */
export const ASSISTANT_ONLY = String.raw`^admin\.(ai|dev-ai|data-center|onyx)[.a-zA-Z0-9-]*\.tsx?$`;
export const ORDERS_ONLY = String.raw`^(_shop[.a-zA-Z0-9$-]*|admin\.orders|admin\.order\.\$id|admin\.catalog|admin\.customers|admin\.invites|join\.\$tier)\.tsx?$`;

export type ProductMode = "orders" | "assistant" | "suite" | undefined;

/** نمط استبعاد ملفات المسارات لوضع البناء المطلوب؛ undefined = بناء موحّد. */
export function productRouteIgnorePattern(mode: ProductMode): string | undefined {
  if (mode === "orders") return ASSISTANT_ONLY;
  if (mode === "assistant") return ORDERS_ONLY;
  return undefined;
}
