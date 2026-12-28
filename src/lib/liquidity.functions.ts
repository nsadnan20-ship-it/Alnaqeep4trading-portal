import { createServerFn } from "@tanstack/react-start";
import { aiApiKey, aiChatCompletionsUrl } from "@/lib/ai/gateway.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePermission } from "@/lib/rbac-guard";

// Daily liquidity decisions — reads only from ai_* snapshots via SECURITY DEFINER
// functions. Never touches Al-Amri store tables. Returns exactly 5 executive
// decisions as JSON, stored in ai_tasks for audit + re-display.

type Decision = {
  priority: "critical" | "high" | "medium";
  category: "liquidity" | "collection" | "payment" | "banking" | "operations";
  title: string;
  action: string;
  impact_yer: number;
  reference: string;
  reasoning: string;
};


async function assertAdmin(ctx: any) {
  await requirePermission(ctx, "ai.view", "liquidity");
}

export const generateDailyLiquidityDecisions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const apiKey = aiApiKey();
    if (!apiKey) throw new Error("missing_ai_key");

    // بيانات مالية فقط — لا يُقرأ أي مصدر مخزون أو أصناف.
    const [kpisRes, oblRes, cashRes, recRes] = await Promise.all([
      context.supabase.rpc("ai_liquidity_kpis"),
      context.supabase.rpc("ai_upcoming_obligations"),
      context.supabase.rpc("ai_cashiers_summary"),
      context.supabase.rpc("ai_customer_receivables_aging"),
    ]);

    const kpis = kpisRes.data?.[0] ?? null;
    const obligations = oblRes.data ?? [];
    const cashiers = cashRes.data ?? [];
    const receivables = recRes.data ?? [];

    const compact = {
      kpis: kpis
        ? {
            cash_on_hand: (kpis as any).cash_on_hand,
            pending_incoming: (kpis as any).pending_incoming,
            variance_total: (kpis as any).variance_total,
            obligations_7d: (kpis as any).obligations_7d,
            obligations_30d: (kpis as any).obligations_30d,
            overdue_obligations: (kpis as any).overdue_obligations,
            net_position_30d: (kpis as any).net_position_30d,
            receivables_total: (kpis as any).receivables_total,
            overdue_receivables: (kpis as any).overdue_receivables,
            receivables_30d: (kpis as any).receivables_30d,
          }
        : null,
      obligations,
      receivables,
      cashiers: (cashiers as any[]).slice(0, 15),
    };

    const hasAny = kpis || obligations.length || cashiers.length || (receivables as any[]).length;
    if (!hasAny) {
      return { decisions: [] as Decision[], generated_at: new Date().toISOString(), empty: true };
    }

    const systemPrompt = [
      "أنت مستشار مالي تنفيذي لإدارة السيولة في بوابة العامري.",
      "المصدر الوحيد للأرقام: JSON المرفق (بيانات مالية فقط: سيولة، ذمم عملاء، التزامات موردين، صرافون).",
      "ممنوع تمامًا اقتراح أي قرار يتعلق بالمخزون أو الأصناف أو المشتريات السلعية — القرارات مالية بحتة.",
      "المطلوب: بالضبط 5 قرارات تنفيذية اليوم لتحسين السيولة وتقليل المخاطر المالية.",
      "قيود صارمة:",
      "1) أعِد JSON فقط بالشكل التالي — لا نص إضافي قبل أو بعد:",
      '{ "decisions": [ { "priority": "critical|high|medium", "category": "liquidity|collection|payment|banking|operations", "title": "...", "action": "أمر تنفيذي واحد واضح", "impact_yer": <رقم بالريال>, "reference": "كود العميل أو المورد أو الصراف", "reasoning": "سبب مختصر من الأرقام" } ] }',
      "2) رتّب القرارات بالأولوية: critical أولاً.",
      "3) لا تخترع أرقامًا أو جهات غير موجودة في البيانات.",
      "4) impact_yer = التوفير المالي أو التحرير النقدي المتوقع بالريال اليمني.",
      "5) عند نقص بيانات فئة معينة، وزّع القرارات على ما هو متاح.",
      `البيانات (JSON): ${JSON.stringify(compact)}`,
    ].join("\n");


    const res = await fetch(aiChatCompletionsUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: "أعطني قرارات اليوم." },
        ],
        response_format: { type: "json_object" },
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`ai_gateway_failed:${res.status}:${t.slice(0, 200)}`);
    }
    const j = await res.json();
    const raw = j.choices?.[0]?.message?.content ?? "{}";
    let parsed: { decisions?: Decision[] } = {};
    try { parsed = JSON.parse(raw); } catch { parsed = {}; }
    const decisions = (parsed.decisions ?? []).slice(0, 5);

    // Store in ai_tasks (isolated audit trail)
    const today = new Date().toISOString().slice(0, 10);
    await context.supabase.from("ai_tasks").insert({
      source: "daily_liquidity_decision",
      title: `قرارات السيولة ${today}`,
      description: JSON.stringify({ decisions, kpis, generated_at: new Date().toISOString() }),
      status: "generated",
      priority: decisions.some((d) => d.priority === "critical") ? "critical" : "high",
    } as any);

    return { decisions, generated_at: new Date().toISOString(), empty: false };
  });

export const getLatestLiquidityDecisions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data } = await context.supabase
      .from("ai_tasks")
      .select("id,title,description,created_at,priority")
      .eq("source", "daily_liquidity_decision")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!data) return { decisions: [] as Decision[], generated_at: null as string | null };
    try {
      const p = JSON.parse((data as any).description || "{}");
      return {
        decisions: (p.decisions ?? []) as Decision[],
        generated_at: p.generated_at ?? (data as any).created_at,
      };
    } catch {
      return { decisions: [] as Decision[], generated_at: (data as any).created_at };
    }
  });
