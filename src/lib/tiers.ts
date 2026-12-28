import type { Tier } from "@/hooks/use-auth";

/** المصطلح المعتمد: «جملة الجملة» = السعر الأساسي (المرجع الوحيد للتسعير). */
export const TIER_LABEL: Record<Tier, string> = {
  wholesale_wholesale: "السعر الأساسي",
  wholesale: "جملة",
  retail: "تجزئة",
};

/** المستوى المرجعي الذي يبني عليه محرك التسعير كل الاحتسابات. */
export const BASE_PRICE_TIER: Tier = "wholesale_wholesale";
export const BASE_PRICE_LABEL = "السعر الأساسي";

/**
 * تسمية الفئة في شاشات العملاء: «جملة الجملة» هي فئة العميل التي
 * تُطبَّق عليها أسعار «السعر الأساسي» للأصناف تلقائيًا عند إنشاء الطلبات.
 */
export const CUSTOMER_TIER_LABEL: Record<Tier, string> = {
  wholesale_wholesale: "جملة الجملة",
  wholesale: "جملة",
  retail: "تجزئة",
};


export const TIER_COLOR: Record<Tier, string> = {
  wholesale_wholesale: "bg-primary text-primary-foreground",
  wholesale: "bg-gold text-white",
  retail: "bg-accent text-accent-foreground",
};

export const ALL_TIERS: Tier[] = ["wholesale_wholesale", "wholesale", "retail"];

// Normalize Arabic/English digits and remove non-digits
export function normalizePhone(input: string): string {
  const map: Record<string, string> = { "٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9" };
  return input.replace(/[٠-٩]/g, (d) => map[d] ?? d).replace(/\D/g, "");
}

// We use phone as identity, converted to a stable pseudo-email
export function phoneToEmail(phone: string): string {
  return `${normalizePhone(phone)}@alamri.app`;
}

export function formatMoney(n: number): string {
  return new Intl.NumberFormat("ar-YE", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n);
}
