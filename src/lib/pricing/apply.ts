/**
 * تطبيق قواعد التسعير على البيانات الفعلية.
 * ------------------------------------------
 * هذا هو المسار الوحيد الذي يكتب الأسعار الناتجة عن المحرك في
 * `product_prices` ويسجّلها في `price_change_log`، فتنعكس فورًا في
 * إدارة الأصناف والمتجر والتقارير (مصدر بيانات واحد).
 */
import { supabase } from "@/integrations/supabase/client";
import { logAudit } from "@/lib/audit";
import type { Tier } from "@/hooks/use-auth";
import {
  previewPricing,
  SCOPE_LABEL,
  type PreviewLine,
  type PricingRule,
  type PricingTarget,
} from "./engine";

export interface ApplyPricingResult {
  applied: number;
  batchId: string;
  lines: PreviewLine[];
}

/** كتابة أسعار المعاينة الجاهزة للتطبيق دفعةً واحدة. */
export async function applyPricingLines(
  lines: readonly PreviewLine[],
  opts: { source?: string; reason?: string } = {},
): Promise<ApplyPricingResult> {
  const toApply = lines.filter((l) => l.willApply);
  const batchId = crypto.randomUUID();
  if (!toApply.length) return { applied: 0, batchId, lines: [] };

  const { data: userRes } = await supabase.auth.getUser();
  const uid = userRes?.user?.id ?? null;

  const priceRows = toApply.map((l) => ({
    product_id: l.productId,
    tier: l.tier,
    price: Number(l.nextPrice.toFixed(2)),
  }));

  for (let i = 0; i < priceRows.length; i += 200) {
    const { error } = await supabase
      .from("product_prices")
      .upsert(priceRows.slice(i, i + 200) as never, { onConflict: "product_id,tier" });
    if (error) throw error;
  }

  const logRows = toApply.map((l) => ({
    product_id: l.productId,
    tier: l.tier,
    old_price: l.currentPrice,
    new_price: Number(l.nextPrice.toFixed(2)),
    source: opts.source ?? "engine",
    rule_id: l.ruleId,
    batch_id: batchId,
    changed_by: uid,
    reason: opts.reason ?? `قاعدة ${l.scope ? SCOPE_LABEL[l.scope] : ""}`,
  }));
  await supabase.from("price_change_log" as never).insert(logRows as never);
  await logAudit("pricing_apply", "product_prices", batchId, {
    count: toApply.length,
    source: opts.source ?? "engine",
  }).catch(() => undefined);

  return { applied: toApply.length, batchId, lines: toApply };
}

/** احتساب القواعد ثم تطبيقها مباشرة على أصناف محددة. */
export async function applyPricingRules(
  rules: readonly PricingRule[],
  targets: readonly PricingTarget[],
  tiers: readonly Tier[],
  opts: { source?: string; reason?: string } = {},
): Promise<ApplyPricingResult> {
  return applyPricingLines(previewPricing(rules, targets, tiers), opts);
}

/** ترتيب الاحتساب: السعر الأساسي أولًا ثم الجملة ثم التجزئة. */
const CASCADE_ORDER: Tier[] = ["wholesale_wholesale", "wholesale", "retail"];

/**
 * تطبيق متسلسل لكل القواعد الفعّالة على المستويات الثلاثة دفعةً واحدة.
 * يبدأ بالسعر الأساسي، ثم يمرّر الناتج الجديد كأساس لاحتساب الجملة والتجزئة،
 * فتتحدّث الأعمدة الثلاثة في «إدارة الأصناف» طرديًا بمجرد اعتماد أي قاعدة.
 *
 * وعند عدم وجود قاعدة فعّالة لمستوى (أو بعد حذف القاعدة) يعود عمود الجملة
 * أو التجزئة تلقائيًا إلى قيمة «السعر الأساسي».
 */
export async function applyPricingCascade(
  rules: readonly PricingRule[],
  targets: readonly PricingTarget[],
  opts: { source?: string; reason?: string } = {},
): Promise<ApplyPricingResult> {
  const active = rules.filter((r) => r.is_active);
  // نسخة قابلة للتحديث حتى يرى كل مستوى الناتج المحدَّث لما قبله.
  const state: PricingTarget[] = targets.map((t) => ({
    ...t,
    current: { ...t.current },
    locked: { ...t.locked },
  }));

  const all: PreviewLine[] = [];
  for (const tier of CASCADE_ORDER) {
    const lines = previewPricing(active, state, [tier], { fallbackToBase: true })
      .filter((l) => l.willApply);
    if (!lines.length) continue;
    const byId = new Map(state.map((t) => [t.productId, t]));
    for (const l of lines) {
      const t = byId.get(l.productId);
      if (!t) continue;
      t.current[tier] = l.nextPrice;
      if (tier === "wholesale_wholesale") t.base = l.nextPrice;
    }
    all.push(...lines);
  }

  return applyPricingLines(all, { source: opts.source ?? "cascade", ...opts });
}

