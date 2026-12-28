/**
 * محرك التسعير الذكي — الشاشة الإدارية.
 * قواعد (صنف/وحدة/مجموعة/افتراضي) × مستويات (السعر الأساسي/جملة/تجزئة)
 * + معاينة قبل الاعتماد + اعتماد + قفل السعر اليدوي + سجل التغييرات.
 * ملاحظة: ربط SELL_PRICE_1 وملفات OnyxPro مؤجَّل — المصدر هنا هو الأسعار الداخلية الحالية.
 */
import { createFileRoute } from "@tanstack/react-router";
import { guardSensitive } from "@/lib/offline/guards";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/use-permissions";
import { applyPricingCascade, applyPricingLines } from "@/lib/pricing/apply";
import { ALL_TIERS, TIER_LABEL, formatMoney } from "@/lib/tiers";
import type { Tier } from "@/hooks/use-auth";
import { toast } from "sonner";
import { logAudit } from "@/lib/audit";
import {
  BASIS_LABEL, MODE_LABEL, RULE_BASES, RULE_MODES, RULE_SCOPES, SCOPE_LABEL,
  previewPricing, summarizePreview,
  type PricingRule, type PricingTarget, type RuleBasis, type RuleMode, type RuleScope,
} from "@/lib/pricing/engine";
import {
  DollarSign, Plus, Trash2, Play, CheckCircle2, Lock, Unlock, History, Sparkles, Search,
} from "lucide-react";

export const Route = createFileRoute("/admin/pricing")({
  head: () => ({
    meta: [
      { title: "محرك التسعير الذكي | بوابة العامري الذكية" },
      { name: "description", content: "قواعد التسعير حسب الصنف والوحدة والمجموعة مع معاينة واعتماد وقفل السعر اليدوي وسجل التغييرات." },
    ],
  }),
  component: PricingPage,
});

type TabKey = "rules" | "preview" | "locks" | "log";

function PricingPage() {
  const { can } = usePermissions();
  const qc = useQueryClient();
  const [tab, setTab] = useState<TabKey>("rules");

  const canView = can("pricing.rules.view");
  const canManage = can("pricing.rules.manage");
  const canApply = can("pricing.apply");
  const canLock = can("pricing.lock");

  const { data: rules } = useQuery({
    queryKey: ["pricing-rules"],
    enabled: canView,
    queryFn: async () => {
      const { data, error } = await supabase.from("pricing_rules" as any).select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return ((data ?? []) as any[]).map((r) => ({ ...r, value: Number(r.value), rounding: Number(r.rounding) })) as PricingRule[];
    },
  });

  const { data: targets } = useQuery({
    queryKey: ["pricing-targets"],
    enabled: canView,
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("id,name,sku,unit,category_id,product_prices(tier,price,is_locked)")
        .is("deleted_at", null)
        .order("name");
      return ((data ?? []) as any[]).map((p): PricingTarget => {
        const current: Record<Tier, number> = { wholesale_wholesale: 0, wholesale: 0, retail: 0 };
        const locked: Partial<Record<Tier, boolean>> = {};
        (p.product_prices ?? []).forEach((pp: any) => {
          current[pp.tier as Tier] = Number(pp.price) || 0;
          if (pp.is_locked) locked[pp.tier as Tier] = true;
        });
        return {
          productId: p.id, name: p.name, sku: p.sku, categoryId: p.category_id ?? null,
          unit: p.unit ?? null,
          // «السعر الأساسي» هو المرجع الوحيد لكل الاحتسابات.
          base: current.wholesale_wholesale || current.wholesale || current.retail || 0,
          cost: null, current, locked,
        };
      });
    },
  });

  const { data: categories } = useQuery({
    queryKey: ["pricing-categories"],
    enabled: canView,
    queryFn: async () => (await supabase.from("categories").select("id,name").order("name")).data ?? [],
  });

  const { data: log } = useQuery({
    queryKey: ["price-change-log"],
    enabled: canView && can("pricing.log.view"),
    queryFn: async () => {
      const { data } = await supabase
        .from("price_change_log" as any)
        .select("id,product_id,tier,old_price,new_price,source,reason,created_at,products(name,sku)")
        .order("created_at", { ascending: false })
        .limit(300);
      return (data ?? []) as any[];
    },
  });

  const units = useMemo(() => {
    const s = new Set<string>();
    (targets ?? []).forEach((t) => { if (t.unit) s.add(t.unit); });
    return [...s].sort();
  }, [targets]);

  if (!canView) {
    return <div className="p-10 text-center text-muted-foreground text-sm">لا تملك صلاحية عرض محرك التسعير</div>;
  }

  return (
    <div className="space-y-4" dir="rtl">
      <div className="flex items-center gap-2">
        <DollarSign className="w-5 h-5 text-primary" />
        <h2 className="text-xl font-extrabold">محرك التسعير الذكي</h2>
        <span className="text-[11px] rounded-full bg-muted px-2 py-1 text-muted-foreground">
          يعتمد على الأسعار الداخلية الحالية
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          ["rules", "القواعد"],
          ["preview", "المعاينة والاعتماد"],
          ["locks", "قفل السعر اليدوي"],
          ["log", "سجل التغييرات"],
        ] as [TabKey, string][]).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`h-9 px-3 rounded-full text-xs font-bold border transition ${
              tab === k ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "rules" && (
        <RulesTab
          rules={rules ?? []}
          products={targets ?? []}
          categories={(categories as any[]) ?? []}
          units={units}
          canManage={canManage}
          canApply={canApply}
          onChanged={() => qc.invalidateQueries()}
        />
      )}

      {tab === "preview" && (
        <PreviewTab
          rules={rules ?? []}
          targets={targets ?? []}
          canApply={canApply}
          onApplied={() => qc.invalidateQueries()}
        />
      )}

      {tab === "locks" && (
        <LocksTab
          targets={targets ?? []}
          canLock={canLock}
          onChanged={() => qc.invalidateQueries()}
        />
      )}

      {tab === "log" && <LogTab rows={log ?? []} />}
    </div>
  );
}

/* ─────────────────────── القواعد ─────────────────────── */
function RulesTab({ rules, products, categories, units, canManage, canApply, onChanged }: {
  rules: PricingRule[];
  products: PricingTarget[];
  categories: { id: string; name: string }[];
  units: string[];
  canManage: boolean;
  canApply: boolean;
  onChanged: () => void;
}) {
  const [autoApply, setAutoApply] = useState(true);
  const [scope, setScope] = useState<RuleScope>("default");
  // «both» تُنشئ قاعدتين متطابقتين: واحدة للجملة وأخرى للتجزئة.
  const [tier, setTier] = useState<Tier | "both">("both");
  const [mode, setMode] = useState<RuleMode>("markup_percent");
  const [basis, setBasis] = useState<RuleBasis>("base");
  const [value, setValue] = useState<number>(0);
  const [rounding, setRounding] = useState<number>(0);
  const [refId, setRefId] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const addRule = async () => {
    if (scope === "product" && !refId) return toast.error("اختر الصنف");
    if (scope === "category" && !refId) return toast.error("اختر المجموعة");
    if (scope === "unit" && !refId) return toast.error("اختر الوحدة");
    setBusy(true);
    const tiers: Tier[] = tier === "both" ? ["wholesale", "retail"] : [tier];
    const payloads: any[] = tiers.map((t) => ({
      scope, tier: t, mode, basis, value: Number(value) || 0, rounding: Number(rounding) || 0,
      notes: notes || null,
      product_id: scope === "product" ? refId : null,
      category_id: scope === "category" ? refId : null,
      unit: scope === "unit" ? refId : null,
    }));
    const { data: created, error } = await supabase
      .from("pricing_rules" as any)
      .insert(payloads)
      .select("*");
    if (error) { setBusy(false); return toast.error(error.message); }
    const createdRules = ((created ?? []) as any[]).map((c) => ({
      ...c, value: Number(c.value), rounding: Number(c.rounding),
    })) as PricingRule[];
    for (const c of createdRules) {
      await logAudit("pricing_rule_create", "pricing_rules", c.id, c as any);
    }

    // اعتماد القاعدة = تأثير فعلي فوري على أسعار الأصناف.
    if (autoApply && canApply && createdRules.length) {
      try {
        // تسلسل كامل: السعر الأساسي ← جملة ← تجزئة، لكل القواعد الفعّالة.
        const res = await applyPricingCascade([...rules.filter((x) => x.is_active), ...createdRules], products, {
          source: "rule_auto",
          reason: `اعتماد قاعدة ${SCOPE_LABEL[scope]}`,
        });
        toast.success(res.applied ? `تمت إضافة القاعدة وتحديث ${res.applied} سعر فعليًا` : "تمت إضافة القاعدة — لا توجد أسعار تحتاج تغييرًا");
      } catch (e: any) {
        toast.error(`أضيفت القاعدة لكن تعذّر التطبيق: ${e?.message ?? e}`);
      }
    } else {
      toast.success("تمت إضافة القاعدة");
    }
    setBusy(false);
    setNotes(""); setValue(0);
    onChanged();
  };


  const toggleActive = async (r: PricingRule) => {
    const next = !r.is_active;
    const { error } = await supabase.from("pricing_rules" as any).update({ is_active: next }).eq("id", r.id);
    if (error) return toast.error(error.message);
    if (canApply) {
      try {
        const res = await applyPricingCascade(
          rules.map((x) => (x.id === r.id ? { ...x, is_active: next } : x)),
          products,
          { source: "rule_toggle", reason: next ? "تفعيل قاعدة" : "إيقاف قاعدة" },
        );
        if (res.applied) toast.success(`تم تحديث ${res.applied} سعر`);
      } catch (e: any) { toast.error(e?.message ?? String(e)); }
    }
    onChanged();
  };

  const removeRule = async (r: PricingRule) => {
    if (!guardSensitive("record.delete")) return;
    if (!confirm("حذف هذه القاعدة؟ ستعود أعمدة الجملة/التجزئة غير المحكومة بقاعدة إلى «السعر الأساسي».")) return;
    const { error } = await supabase.from("pricing_rules" as any).delete().eq("id", r.id);
    if (error) return toast.error(error.message);
    await logAudit("pricing_rule_delete", "pricing_rules", r.id, {});
    // إعادة احتساب فورية: بلا قاعدة ← الجملة والتجزئة = السعر الأساسي.
    if (canApply) {
      try {
        const res = await applyPricingCascade(
          rules.filter((x) => x.id !== r.id),
          products,
          { source: "rule_delete", reason: "حذف قاعدة — إرجاع الأسعار للسعر الأساسي" },
        );
        toast.success(res.applied ? `تم حذف القاعدة وإرجاع ${res.applied} سعر للسعر الأساسي` : "تم حذف القاعدة");
      } catch (e: any) { toast.error(e?.message ?? String(e)); }
    }
    onChanged();
  };


  const refLabel = (r: PricingRule) => {
    if (r.scope === "product") return products.find((p) => p.productId === r.product_id)?.name ?? "-";
    if (r.scope === "category") return categories.find((c) => c.id === r.category_id)?.name ?? "-";
    if (r.scope === "unit") return r.unit ?? "-";
    return "كل الأصناف";
  };

  return (
    <div className="space-y-4">
      {canManage && (
        <div className="rounded-2xl border bg-card p-4 space-y-3">
          <div className="font-bold text-sm flex items-center gap-2"><Plus className="w-4 h-4 text-primary" /> قاعدة تسعير جديدة</div>
          <div className="grid md:grid-cols-4 gap-3">
            <Field label="النطاق">
              <select value={scope} onChange={(e) => { setScope(e.target.value as RuleScope); setRefId(""); }} className="input">
                {RULE_SCOPES.map((s) => <option key={s} value={s}>{SCOPE_LABEL[s]}</option>)}
              </select>
            </Field>
            {scope !== "default" && (
              <Field label={scope === "product" ? "الصنف" : scope === "category" ? "المجموعة" : "الوحدة"}>
                <select value={refId} onChange={(e) => setRefId(e.target.value)} className="input">
                  <option value="">— اختر —</option>
                  {scope === "product" && products.map((p) => <option key={p.productId} value={p.productId}>{p.name}</option>)}
                  {scope === "category" && categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  {scope === "unit" && units.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </Field>
            )}
            <Field label="المستوى">
              <select value={tier} onChange={(e) => setTier(e.target.value as Tier | "both")} className="input">
                <option value="both">الجملة والتجزئة معًا</option>
                {ALL_TIERS.map((t) => <option key={t} value={t}>{TIER_LABEL[t]}</option>)}
              </select>
            </Field>

            <Field label="طريقة الاحتساب">
              <select value={mode} onChange={(e) => setMode(e.target.value as RuleMode)} className="input">
                {RULE_MODES.map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
              </select>
            </Field>
            <Field label="الأساس">
              <select value={basis} onChange={(e) => setBasis(e.target.value as RuleBasis)} className="input">
                {RULE_BASES.map((b) => <option key={b} value={b}>{BASIS_LABEL[b]}</option>)}
              </select>
            </Field>
            <Field label="القيمة">
              <input type="number" step="0.01" value={value} onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setValue(Number(e.target.value))} className="input" />
            </Field>
            <Field label="التقريب (0 = بدون)">
              <input type="number" step="0.01" value={rounding} onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setRounding(Number(e.target.value))} className="input" />
            </Field>
            <Field label="ملاحظات">
              <input value={notes} onChange={(e) => setNotes(e.target.value)} className="input" placeholder="اختياري" />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold">
            <input type="checkbox" checked={autoApply} onChange={(e) => setAutoApply(e.target.checked)} />
            تطبيق القاعدة فورًا على أسعار الأصناف عند الإضافة
          </label>
          <button disabled={busy} onClick={addRule}
            className="h-10 px-4 rounded-lg bg-primary text-primary-foreground font-bold text-sm disabled:opacity-50 flex items-center gap-1">
            <Plus className="w-4 h-4" /> إضافة القاعدة
          </button>
        </div>
      )}

      <div className="rounded-2xl border bg-card overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              <Th>النطاق</Th><Th>المرجع</Th><Th>المستوى</Th><Th>الاحتساب</Th><Th>الأساس</Th>
              <Th>القيمة</Th><Th>التقريب</Th><Th>الحالة</Th><Th>—</Th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rules.map((r) => (
              <tr key={r.id} className={r.is_active ? "" : "opacity-50"}>
                <Td>{SCOPE_LABEL[r.scope]}</Td>
                <Td>{refLabel(r)}</Td>
                <Td>{TIER_LABEL[r.tier]}</Td>
                <Td>{MODE_LABEL[r.mode]}</Td>
                <Td>{BASIS_LABEL[r.basis]}</Td>
                <Td>{r.value}</Td>
                <Td>{r.rounding || "-"}</Td>
                <Td>
                  <button disabled={!canManage} onClick={() => toggleActive(r)}
                    className={`px-2 py-1 rounded-full font-semibold ${r.is_active ? "bg-emerald-100 text-emerald-700" : "bg-muted"}`}>
                    {r.is_active ? "مفعّلة" : "موقوفة"}
                  </button>
                </Td>
                <Td>
                  {canManage && (
                    <button onClick={() => removeRule(r)} className="text-destructive"><Trash2 className="w-4 h-4" /></button>
                  )}
                </Td>
              </tr>
            ))}
            {!rules.length && <tr><td colSpan={9} className="p-8 text-center text-muted-foreground">لا توجد قواعد بعد</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─────────────────────── المعاينة والاعتماد ─────────────────────── */
function PreviewTab({ rules, targets, canApply, onApplied }: {
  rules: PricingRule[]; targets: PricingTarget[]; canApply: boolean; onApplied: () => void;
}) {
  const [tiers, setTiers] = useState<Tier[]>([...ALL_TIERS]);
  const [q, setQ] = useState("");
  const [ran, setRan] = useState(false);
  const [busy, setBusy] = useState(false);

  const lines = useMemo(
    () => (ran ? previewPricing(rules, targets, tiers, { fallbackToBase: true }) : []),
    [ran, rules, targets, tiers],
  );
  const summary = useMemo(() => summarizePreview(lines), [lines]);
  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    const base = lines.filter((l) => l.willApply || l.locked);
    return s ? base.filter((l) => l.name.toLowerCase().includes(s) || (l.sku ?? "").toLowerCase().includes(s)) : base;
  }, [lines, q]);

  const apply = async () => {
    if (!guardSensitive("pricing.apply")) return;
    const toApply = lines.filter((l) => l.willApply);
    if (!toApply.length) return toast.info("لا توجد تغييرات لاعتمادها");
    if (!confirm(`اعتماد ${toApply.length} تغيير سعر؟`)) return;
    setBusy(true);
    try {
      const res = await applyPricingLines(toApply);
      toast.success(`تم اعتماد ${res.applied} سعر وتحديث إدارة الأصناف`);
      setRan(false);
      onApplied();
    } catch (e: any) {
      toast.error(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold">المستويات:</span>
          {ALL_TIERS.map((t) => {
            const on = tiers.includes(t);
            return (
              <button key={t} onClick={() => { setTiers((prev) => on ? prev.filter((x) => x !== t) : [...prev, t]); setRan(false); }}
                className={`h-8 px-3 rounded-full text-xs font-bold border ${on ? "bg-primary text-primary-foreground border-primary" : "bg-background"}`}>
                {TIER_LABEL[t]}
              </button>
            );
          })}
          <button onClick={() => setRan(true)} disabled={!tiers.length}
            className="h-9 px-4 rounded-lg bg-gold text-gold-foreground font-bold text-sm flex items-center gap-1 disabled:opacity-50 mr-auto">
            <Play className="w-4 h-4" /> تشغيل المعاينة
          </button>
        </div>
        {ran && (
          <div className="grid grid-cols-2 md:grid-cols-6 gap-2 text-center">
            <Kpi label="سيُطبَّق" value={summary.willApply} tone="ok" />
            <Kpi label="ارتفاع" value={summary.increases} />
            <Kpi label="انخفاض" value={summary.decreases} />
            <Kpi label="مقفول" value={summary.locked} tone="warn" />
            <Kpi label="بدون تغيير" value={summary.unchanged} />
            <Kpi label="بدون قاعدة" value={summary.noRule} />
          </div>
        )}
      </div>

      {ran && (
        <>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث في المعاينة..."
                className="pr-9 pl-3 h-10 rounded-lg border bg-background w-full text-sm" />
            </div>
            {canApply && (
              <button disabled={busy || !summary.willApply} onClick={apply}
                className="h-10 px-4 rounded-lg bg-primary text-primary-foreground font-bold text-sm flex items-center gap-1 disabled:opacity-50">
                <CheckCircle2 className="w-4 h-4" /> اعتماد وتطبيق ({summary.willApply})
              </button>
            )}
          </div>

          <div className="rounded-2xl border bg-card overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr><Th>الصنف</Th><Th>رقم الصنف</Th><Th>المستوى</Th><Th>الحالي</Th><Th>الجديد</Th><Th>الفرق</Th><Th>القاعدة</Th><Th>الحالة</Th></tr>
              </thead>
              <tbody className="divide-y">
                {visible.slice(0, 500).map((l, i) => (
                  <tr key={`${l.productId}-${l.tier}-${i}`} className={l.locked ? "bg-amber-50/60" : ""}>
                    <Td>{l.name}</Td>
                    <Td>{l.sku ?? "-"}</Td>
                    <Td>{TIER_LABEL[l.tier]}</Td>
                    <Td>{formatMoney(l.currentPrice)}</Td>
                    <Td className="font-bold">{formatMoney(l.nextPrice)}</Td>
                    <Td className={l.delta > 0 ? "text-emerald-700" : l.delta < 0 ? "text-destructive" : ""}>
                      {l.delta === 0 ? "-" : `${l.delta > 0 ? "+" : ""}${l.delta.toFixed(2)} (${l.deltaPct.toFixed(1)}%)`}
                    </Td>
                    <Td>{l.scope ? SCOPE_LABEL[l.scope] : "-"}</Td>
                    <Td>{l.locked ? <span className="text-amber-700 font-semibold flex items-center gap-1"><Lock className="w-3 h-3" /> مقفول</span> : "سيُطبَّق"}</Td>
                  </tr>
                ))}
                {!visible.length && <tr><td colSpan={8} className="p-8 text-center text-muted-foreground">لا نتائج للمعاينة</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}

      {!ran && (
        <div className="rounded-2xl border bg-card p-10 text-center text-sm text-muted-foreground flex flex-col items-center gap-2">
          <Sparkles className="w-6 h-6 text-primary" />
          شغّل المعاينة لعرض الأسعار المقترحة قبل اعتمادها. لا يُطبَّق أي تغيير قبل الاعتماد.
        </div>
      )}
    </div>
  );
}

/* ─────────────────────── قفل السعر اليدوي ─────────────────────── */
function LocksTab({ targets, canLock, onChanged }: {
  targets: PricingTarget[]; canLock: boolean; onChanged: () => void;
}) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const base = s ? targets.filter((t) => t.name.toLowerCase().includes(s) || (t.sku ?? "").toLowerCase().includes(s)) : targets;
    return base.slice(0, 300);
  }, [targets, q]);

  const toggle = async (productId: string, tier: Tier, locked: boolean) => {
    const { data: userRes } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("product_prices")
      .update({ is_locked: !locked, locked_by: !locked ? userRes?.user?.id ?? null : null, locked_at: !locked ? new Date().toISOString() : null } as any)
      .eq("product_id", productId).eq("tier", tier);
    if (error) return toast.error(error.message);
    await logAudit(locked ? "price_unlock" : "price_lock", "product_prices", productId, { tier });
    toast.success(locked ? "تم فك القفل" : "تم قفل السعر");
    onChanged();
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        السعر المقفول لا يتغير عبر محرك التسعير ولا عبر أي تحديث آلي — الحماية مطبَّقة أيضًا على مستوى قاعدة البيانات.
      </p>
      <div className="relative">
        <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث عن صنف..."
          className="pr-9 pl-3 h-10 rounded-lg border bg-background w-full text-sm" />
      </div>
      <div className="rounded-2xl border bg-card overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr><Th>الصنف</Th>{ALL_TIERS.map((t) => <Th key={t}>{TIER_LABEL[t]}</Th>)}</tr>
          </thead>
          <tbody className="divide-y">
            {list.map((t) => (
              <tr key={t.productId}>
                <Td>{t.name}<div className="text-[10px] text-muted-foreground">{t.sku ?? ""}</div></Td>
                {ALL_TIERS.map((tier) => {
                  const locked = !!t.locked[tier];
                  return (
                    <Td key={tier}>
                      <button disabled={!canLock} onClick={() => toggle(t.productId, tier, locked)}
                        className={`h-8 px-2 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${
                          locked ? "bg-amber-100 text-amber-800 border-amber-300" : "hover:bg-muted"
                        } ${canLock ? "" : "opacity-50 cursor-not-allowed"}`}>
                        {locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                        {formatMoney(t.current[tier])}
                      </button>
                    </Td>
                  );
                })}
              </tr>
            ))}
            {!list.length && <tr><td colSpan={4} className="p-8 text-center text-muted-foreground">لا نتائج</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─────────────────────── سجل التغييرات ─────────────────────── */
function LogTab({ rows }: { rows: any[] }) {
  return (
    <div className="rounded-2xl border bg-card overflow-x-auto">
      <div className="p-3 border-b font-bold text-sm flex items-center gap-2"><History className="w-4 h-4 text-primary" /> سجل تغييرات الأسعار</div>
      <table className="w-full text-xs">
        <thead className="bg-muted/50 text-muted-foreground">
          <tr><Th>التاريخ</Th><Th>الصنف</Th><Th>المستوى</Th><Th>القديم</Th><Th>الجديد</Th><Th>المصدر</Th><Th>السبب</Th></tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.id}>
              <Td>{new Date(r.created_at).toLocaleString("ar")}</Td>
              <Td>{r.products?.name ?? r.product_id}</Td>
              <Td>{TIER_LABEL[r.tier as Tier] ?? r.tier}</Td>
              <Td>{r.old_price == null ? "-" : formatMoney(Number(r.old_price))}</Td>
              <Td className="font-bold">{formatMoney(Number(r.new_price))}</Td>
              <Td>{r.source === "engine" ? "محرك التسعير" : "يدوي"}</Td>
              <Td>{r.reason ?? "-"}</Td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">لا توجد تغييرات مسجلة</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

/* ─────────────────────── عناصر مشتركة ─────────────────────── */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="field-label-gradient">{label}</span>
      <div className="field-body mt-1 [&>*]:w-full [&>*]:h-10 [&>*]:rounded-lg [&>*]:border [&>*]:px-3 [&>*]:text-sm">
        {children}
      </div>
    </label>
  );
}
function Th({ children }: { children: React.ReactNode }) {
  return <th className="p-2 text-right font-semibold whitespace-nowrap">{children}</th>;
}
function Td({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  return <td className={`p-2 whitespace-nowrap ${className}`}>{children}</td>;
}
function Kpi({ label, value, tone }: { label: string; value: number; tone?: "ok" | "warn" }) {
  return (
    <div className="rounded-xl border p-2">
      <div className="text-[10px] text-muted-foreground">{label}</div>
      <div className={`text-lg font-extrabold ${tone === "ok" ? "text-emerald-700" : tone === "warn" ? "text-amber-600" : "text-primary"}`}>{value}</div>
    </div>
  );
}
