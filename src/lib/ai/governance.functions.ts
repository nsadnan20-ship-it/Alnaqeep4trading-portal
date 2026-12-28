import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePermission } from "@/lib/rbac-guard";

/**
 * المرحلة 5 — واجهات حوكمة الذكاء الاصطناعي (خادمية فقط).
 * الأرقام تُحسب في قاعدة البيانات؛ هذه الطبقة تقرأ وتوجّه لا أكثر.
 */

export interface QuotaStatus {
  organization_id: string;
  daily_cost: number; daily_limit: number; daily_pct: number;
  monthly_cost: number; monthly_limit: number; monthly_pct: number;
  per_request_token_limit: number;
  blocked: boolean; requests_today: number;
}

export const getAiGovernance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context as never, "ai.view", "getAiGovernance");

    const [quotaRes, ledgerRes, cardsRes, dailyRes] = await Promise.all([
      context.supabase.rpc("ai_quota_status", { _org: "default" }),
      context.supabase
        .from("ai_usage_ledger")
        .select("ledger_id,request_id,feature,model_name,input_tokens,output_tokens,estimated_cost,execution_time_ms,status,routing_tier,created_at")
        .order("created_at", { ascending: false })
        .limit(100),
      context.supabase
        .from("ai_action_cards")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(120),
      context.supabase
        .from("ai_usage_ledger")
        .select("estimated_cost,input_tokens,output_tokens,created_at")
        .gte("created_at", new Date(Date.now() - 7 * 864e5).toISOString()),
    ]);

    const quotaRow = (quotaRes.data as unknown as QuotaStatus[] | null)?.[0] ?? null;
    const quota: QuotaStatus | null = quotaRow
      ? {
          organization_id: String(quotaRow.organization_id),
          daily_cost: Number(quotaRow.daily_cost),
          daily_limit: Number(quotaRow.daily_limit),
          daily_pct: Number(quotaRow.daily_pct),
          monthly_cost: Number(quotaRow.monthly_cost),
          monthly_limit: Number(quotaRow.monthly_limit),
          monthly_pct: Number(quotaRow.monthly_pct),
          per_request_token_limit: Number(quotaRow.per_request_token_limit),
          blocked: Boolean(quotaRow.blocked),
          requests_today: Number(quotaRow.requests_today),
        }
      : null;

    const byDay = new Map<string, { day: string; cost: number; tokens: number; calls: number }>();
    for (const row of (dailyRes.data ?? []) as Array<Record<string, unknown>>) {
      const day = String(row["created_at"]).slice(0, 10);
      const entry = byDay.get(day) ?? { day, cost: 0, tokens: 0, calls: 0 };
      entry.cost += Number(row["estimated_cost"] ?? 0);
      entry.tokens += Number(row["input_tokens"] ?? 0) + Number(row["output_tokens"] ?? 0);
      entry.calls += 1;
      byDay.set(day, entry);
    }

    return {
      quota,
      ledger: ledgerRes.data ?? [],
      cards: cardsRes.data ?? [],
      daily: Array.from(byDay.values()).sort((a, b) => a.day.localeCompare(b.day)),
    };
  });

/** تشغيل محرك القواعد المستقل — لا يستدعي أي نموذج ذكاء. */
export const runRuleEngine = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context as never, "ai.alerts.manage", "runRuleEngine");
    const { data, error } = await context.supabase.rpc("run_ai_rule_engine", { _org: "default" });
    if (error) throw new Error(error.message);
    return { rules: (data ?? []) as unknown as Array<{ rule: string; cards_created: number }> };
  });

const decideSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["done", "dismissed", "open"]),
  note: z.string().max(500).optional(),
});

/** اعتماد أو تجاهل بطاقة توصية (يُسجَّل صاحب القرار ووقته). */
export const decideActionCard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => decideSchema.parse(d))
  .handler(async ({ data, context }) => {
    await requirePermission(context as never, "ai.alerts.manage", "decideActionCard");
    const { error } = await context.supabase
      .from("ai_action_cards")
      .update({
        status: data.status,
        decided_by: context.userId,
        decided_at: data.status === "open" ? null : new Date().toISOString(),
        decision_note: data.note ?? null,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const quotaSchema = z.object({
  daily_cost_limit: z.number().min(0).max(10000),
  monthly_cost_limit: z.number().min(0).max(100000),
  per_request_token_limit: z.number().int().min(500).max(200000),
  enabled: z.boolean(),
});

export const updateAiQuota = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => quotaSchema.parse(d))
  .handler(async ({ data, context }) => {
    await requirePermission(context as never, "ai.settings.manage", "updateAiQuota");
    const { error } = await context.supabase
      .from("ai_quotas")
      .update(data)
      .eq("organization_id", "default");
    if (error) throw new Error(error.message);
    return { ok: true };
  });
