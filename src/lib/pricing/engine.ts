/**
 * محرك التسعير الذكي — منطق خالص (Pure) قابل للاختبار.
 * ------------------------------------------------------
 * يعتمد على الأسعار الداخلية الحالية فقط (لا ربط بملفات OnyxPro أو SELL_PRICE_1 — مؤجَّل).
 *
 * المستويات: السعر الأساسي · جملة · تجزئة
 * أولوية القواعد: صنف > وحدة > مجموعة > افتراضي
 * القفل اليدوي: أي سعر مقفول لا يتغير أبدًا عبر المحرك (وتمنعه قاعدة البيانات أيضًا).
 */

import type { Tier } from "@/hooks/use-auth";

export const RULE_SCOPES = ["product", "unit", "category", "default"] as const;
export type RuleScope = (typeof RULE_SCOPES)[number];

/** الأولوية: الأصغر = الأعلى أسبقية */
export const SCOPE_PRIORITY: Record<RuleScope, number> = {
  product: 0,
  unit: 1,
  category: 2,
  default: 3,
};

export const SCOPE_LABEL: Record<RuleScope, string> = {
  product: "حسب الصنف",
  unit: "حسب الوحدة",
  category: "حسب المجموعة",
  default: "افتراضي",
};

export const RULE_MODES = ["markup_percent", "margin_percent", "fixed", "delta"] as const;
export type RuleMode = (typeof RULE_MODES)[number];

export const MODE_LABEL: Record<RuleMode, string> = {
  markup_percent: "نسبة إضافة % على الأساس",
  margin_percent: "هامش ربح % من سعر البيع",
  fixed: "سعر ثابت",
  delta: "إضافة/خصم مبلغ",
};

export const RULE_BASES = ["base", "cost", "current"] as const;
export type RuleBasis = (typeof RULE_BASES)[number];

export const BASIS_LABEL: Record<RuleBasis, string> = {
  base: "السعر الأساسي الداخلي",
  cost: "التكلفة",
  current: "السعر الحالي للمستوى",
};

export interface PricingRule {
  id: string;
  scope: RuleScope;
  product_id: string | null;
  category_id: string | null;
  unit: string | null;
  tier: Tier;
  basis: RuleBasis;
  mode: RuleMode;
  value: number;
  rounding: number;
  is_active: boolean;
  notes?: string | null;
}

export interface PricingTarget {
  productId: string;
  name: string;
  sku?: string | null;
  categoryId: string | null;
  unit: string | null;
  /** السعر الأساسي الداخلي (يُشتق من سعر التجزئة الحالي أو المعتمد داخليًا) */
  base: number;
  /** التكلفة الداخلية إن توفرت */
  cost?: number | null;
  /** الأسعار الحالية لكل مستوى */
  current: Record<Tier, number>;
  /** المستويات المقفولة يدويًا */
  locked: Partial<Record<Tier, boolean>>;
}

/** اختيار القاعدة الأنسب لصنف/مستوى محدد وفق الأولوية */
export function resolveRule(
  rules: readonly PricingRule[],
  target: PricingTarget,
  tier: Tier,
): PricingRule | null {
  const candidates = rules.filter((r) => {
    if (!r.is_active || r.tier !== tier) return false;
    switch (r.scope) {
      case "product":
        return !!r.product_id && r.product_id === target.productId;
      case "unit":
        return !!r.unit && !!target.unit &&
          r.unit.trim().toLowerCase() === target.unit.trim().toLowerCase();
      case "category":
        return !!r.category_id && r.category_id === target.categoryId;
      case "default":
        return true;
      default:
        return false;
    }
  });
  if (!candidates.length) return null;
  return [...candidates].sort(
    (a, b) => SCOPE_PRIORITY[a.scope] - SCOPE_PRIORITY[b.scope],
  )[0]!;
}

export function basisValue(target: PricingTarget, tier: Tier, basis: RuleBasis): number {
  if (basis === "cost") return Number(target.cost ?? 0) || 0;
  if (basis === "current") return Number(target.current[tier]) || 0;
  return Number(target.base) || 0;
}

export function roundTo(value: number, step: number): number {
  if (!step || step <= 0) return Math.round(value * 100) / 100;
  return Math.round(value / step) * step;
}

/** احتساب السعر الناتج عن قاعدة */
export function computePrice(rule: PricingRule, target: PricingTarget): number {
  const b = basisValue(target, rule.tier, rule.basis);
  const v = Number(rule.value) || 0;
  let out: number;
  switch (rule.mode) {
    case "fixed":
      out = v;
      break;
    case "delta":
      out = b + v;
      break;
    case "margin_percent":
      out = v >= 100 ? b : b / (1 - v / 100);
      break;
    case "markup_percent":
    default:
      out = b * (1 + v / 100);
      break;
  }
  if (!Number.isFinite(out) || out < 0) out = 0;
  return roundTo(out, Number(rule.rounding) || 0);
}

export interface PreviewLine {
  productId: string;
  name: string;
  sku?: string | null;
  tier: Tier;
  currentPrice: number;
  nextPrice: number;
  delta: number;
  deltaPct: number;
  ruleId: string | null;
  scope: RuleScope | null;
  locked: boolean;
  /** هل سيُطبَّق فعليًا عند الاعتماد */
  willApply: boolean;
  skipReason?: "locked" | "no_rule" | "unchanged";
}

export interface PreviewOptions {
  /**
   * عند غياب أي قاعدة فعّالة لمستوى الجملة أو التجزئة، تعود التسعيرة تلقائيًا
   * إلى «السعر الأساسي» باعتباره السعر الجذري لكل الأعمدة.
   */
  fallbackToBase?: boolean;
}

/** معاينة نتيجة تطبيق القواعد قبل الاعتماد */
export function previewPricing(
  rules: readonly PricingRule[],
  targets: readonly PricingTarget[],
  tiers: readonly Tier[],
  opts: PreviewOptions = {},
): PreviewLine[] {
  const out: PreviewLine[] = [];
  for (const t of targets) {
    for (const tier of tiers) {
      const rule = resolveRule(rules, t, tier);
      const currentPrice = Number(t.current[tier]) || 0;
      const locked = !!t.locked[tier];
      const basePrice = Number(t.base) || 0;
      // بلا قاعدة: الجملة والتجزئة ترجعان للسعر الأساسي (السعر الجذري).
      const fallback =
        opts.fallbackToBase && tier !== "wholesale_wholesale" && basePrice > 0
          ? basePrice
          : currentPrice;
      const nextPrice = rule ? computePrice(rule, t) : fallback;
      const changed = Math.abs(nextPrice - currentPrice) >= 0.005;
      const skipReason = locked
        ? "locked"
        : !rule && nextPrice === currentPrice
          ? "no_rule"
          : !changed
            ? "unchanged"
            : undefined;
      out.push({
        productId: t.productId,
        name: t.name,
        sku: t.sku ?? null,
        tier,
        currentPrice,
        nextPrice,
        delta: nextPrice - currentPrice,
        deltaPct: currentPrice > 0 ? ((nextPrice - currentPrice) / currentPrice) * 100 : 0,
        ruleId: rule?.id ?? null,
        scope: rule?.scope ?? null,
        locked,
        willApply: !skipReason,
        ...(skipReason ? { skipReason } : {}),
      });
    }
  }
  return out;
}


export interface PreviewSummary {
  total: number;
  willApply: number;
  locked: number;
  unchanged: number;
  noRule: number;
  increases: number;
  decreases: number;
}

export function summarizePreview(lines: readonly PreviewLine[]): PreviewSummary {
  const s: PreviewSummary = {
    total: lines.length, willApply: 0, locked: 0, unchanged: 0,
    noRule: 0, increases: 0, decreases: 0,
  };
  for (const l of lines) {
    if (l.willApply) {
      s.willApply++;
      if (l.delta > 0) s.increases++;
      else if (l.delta < 0) s.decreases++;
    } else if (l.skipReason === "locked") s.locked++;
    else if (l.skipReason === "unchanged") s.unchanged++;
    else if (l.skipReason === "no_rule") s.noRule++;
  }
  return s;
}
