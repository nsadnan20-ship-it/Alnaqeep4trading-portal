import { createServerFn } from "@tanstack/react-start";
import { aiApiKey, aiChatCompletionsUrl } from "@/lib/ai/gateway.server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePermission } from "@/lib/rbac-guard";
import { sanitizeConversation, READ_ONLY_DIRECTIVE, INTERNAL_SCOPE_DIRECTIVE } from "@/lib/ai/guardrails";
import { sanitizeUntrusted, redactSensitive, routeAiRequest } from "@/lib/ai/sanitize";
import {
  buildDeterministicMetrics, NUMERIC_BAN_DIRECTIVE, pickModel, deterministicAnswer,
  verifyNumericGrounding, extractStructuredRecommendations,
} from "@/lib/ai/deterministic";

const inputSchema = z.object({
  messages: z.array(z.object({
    role: z.enum(["user", "assistant", "system"]),
    content: z.string().min(1).max(4000),
  })).min(1).max(20),
});

export const askAiAssistant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => inputSchema.parse(data))
  .handler(async ({ data, context }) => {
    // التحقق الخادمي عبر السجل المركزي
    await requirePermission(context as any, "ai.assistant.use", "askAiAssistant");

    // المساعد للقراءة فقط: تنظيف مدخلات المستخدم ومنع أي تعليمات نظام قادمة من العميل.
    const safeMessages = sanitizeConversation(data.messages);
    if (safeMessages.length === 0) throw new Error("empty_messages");

    // خط التنقية: كل رسالة مستخدم محتوى غير موثوق يمر بالكشف والتحييد قبل النموذج.
    const injectionFlags: string[] = [];
    for (let i = 0; i < safeMessages.length; i += 1) {
      const clean = sanitizeUntrusted(safeMessages[i].content, 4000);
      if (clean.blocked) throw new Error("input_blocked_injection");
      injectionFlags.push(...clean.detections);
      safeMessages[i] = { ...safeMessages[i], content: clean.text };
    }

    // سقف الاستهلاك: عند بلوغ 100% يتحول النظام للبديل المبني على القواعد.
    const { data: quotaRows } = await context.supabase.rpc("ai_quota_status", { _org: "default" });
    const quota = (quotaRows as unknown as Array<Record<string, unknown>> | null)?.[0] ?? null;
    if (quota && quota["blocked"] === true) {
      const { data: fallbackCards } = await context.supabase
        .from("ai_action_cards")
        .select("title,why,expected_impact")
        .eq("status", "open")
        .order("severity", { ascending: true })
        .limit(8);
      const lines = (fallbackCards ?? []).map(
        (c: { title: string; why: string; expected_impact: string }) =>
          `- **${c.title}**\n  - السبب: ${c.why}\n  - الأثر المتوقع: ${c.expected_impact}`,
      );
      return {
        answer: [
          "بلغت المؤسسة سقف استهلاك الذكاء الاصطناعي لهذه الفترة، لذلك تم التحويل تلقائياً إلى التوصيات المبنية على القواعد الثابتة (Rule-Based Fallback):",
          lines.length ? lines.join("\n") : "لا توجد توصيات مفتوحة من محرك القواعد حالياً.",
        ].join("\n\n"),
        fallback: true as const,
      };
    }

    const apiKey = aiApiKey();
    if (!apiKey) throw new Error("missing_ai_key");

    // Gather compact context from AI snapshots (all financial + inventory sources)
    const [salesRes, lowRes, kpisRes, oblRes, cashRes, turnRes, recRes] = await Promise.all([
      context.supabase.rpc("ai_sales_summary", { _months: 6 }),
      context.supabase.rpc("ai_low_stock", { _days_cover: 14 }),
      context.supabase.rpc("ai_liquidity_kpis"),
      context.supabase.rpc("ai_upcoming_obligations"),
      context.supabase.rpc("ai_cashiers_summary"),
      context.supabase.rpc("ai_inventory_turnover", { _months: 6 }),
      context.supabase.rpc("ai_customer_receivables_aging"),
    ]);
    const topSummary = salesRes.data ?? [];
    const low = lowRes.data ?? [];
    const kpis = kpisRes.data?.[0] ?? null;
    const obligations = oblRes.data ?? [];
    const cashiers = (cashRes.data ?? []).slice(0, 15);
    const turnover = turnRes.data ?? [];
    const receivables = recRes.data ?? [];

    const skus = Array.from(new Set<string>([
      ...((topSummary as any[]).slice(0, 10).map((r: any) => r.sku as string)),
      ...((low as any[]).slice(0, 10).map((r: any) => r.sku as string)),
    ]));
    const nameMap: Record<string, { name: string; unit: string | null; category: string | null }> = {};
    if (skus.length) {
      const { data: prods } = await context.supabase
        .from("ai_products_snapshot")
        .select("sku,name,unit,category,created_at")
        .in("sku", skus)
        .order("created_at", { ascending: false });
      for (const p of (prods ?? []) as any[]) {
        if (!nameMap[p.sku]) nameMap[p.sku] = { name: p.name, unit: p.unit, category: p.category };
      }
    }

    const topSellers = (topSummary as any[]).slice(0, 10).map((r: any) => ({
      sku: r.sku,
      name: nameMap[r.sku]?.name ?? null,
      unit: nameMap[r.sku]?.unit ?? null,
      category: nameMap[r.sku]?.category ?? null,
      total_qty: Number(r.total_qty),
      total_revenue: Number(r.total_revenue),
      avg_daily: Number(r.avg_daily),
      days_active: r.days_active,
    }));
    const lowStock = (low as any[]).slice(0, 10).map((r: any) => ({
      sku: r.sku,
      name: nameMap[r.sku]?.name ?? null,
      unit: nameMap[r.sku]?.unit ?? null,
      current_qty: Number(r.current_qty),
      avg_daily: Number(r.avg_daily),
      days_left: r.days_left == null ? null : Number(r.days_left),
      reason: r.days_left != null && Number(r.days_left) <= 3
        ? "قرب نفاد حرج"
        : "انخفاض المخزون مقابل متوسط الطلب اليومي",
    }));
    const topFrozen = (turnover as any[])
      .filter((r) => Number(r.frozen_capital) > 0)
      .slice(0, 15)
      .map((r) => ({
        sku: r.sku, name: r.name,
        stock: Number(r.current_qty),
        turnover_days: r.turnover_days != null ? Math.round(Number(r.turnover_days)) : null,
        frozen: Math.round(Number(r.frozen_capital)),
        velocity: r.velocity_class,
      }));

    // إجماليات المحفظة — تُحسب خادمياً من اللقطات التشغيلية (لا يحسبها النموذج).
    const [prodCount, custCount, salesRows] = await Promise.all([
      context.supabase.from("ai_products_snapshot").select("sku", { count: "exact", head: true }),
      context.supabase.from("ai_customers_snapshot").select("code", { count: "exact", head: true }),
      context.supabase.from("ai_sales_snapshot").select("sku", { count: "exact", head: true }),
    ]);
    const portfolio = {
      products_total: Number(prodCount.count ?? 0),
      customers_total: Number(custCount.count ?? 0),
      sales_records_total: Number(salesRows.count ?? 0),
      sales_total_qty: Math.round(
        (topSummary as any[]).reduce((a, r) => a + Number(r.total_qty ?? 0), 0) * 100,
      ) / 100,
      sales_total_revenue: Math.round(
        (topSummary as any[]).reduce((a, r) => a + Number(r.total_revenue ?? 0), 0) * 100,
      ) / 100,
      low_stock_items_total: (low as any[]).length,
      analysis_window_months: 6,
    };

    const rawCtx = {
      kpis, obligations, receivables, cashiers, portfolio,
      top_sellers: topSellers, low_stock: lowStock, top_frozen_items: topFrozen,
    };
    // سياسة التوجيه: البيانات الحساسة لا تخرج؛ ما يُمرَّر للنموذج مجرّد من هوية العملاء.
    const routing = routeAiRequest(rawCtx);
    const compactCtx = redactSensitive(rawCtx);

    // التحليلات الحتمية: كل الأرقام تُحسب هنا، والنموذج يقتبس فقط.
    const historicalPoints = Math.max(
      0,
      ...(topSummary as Array<Record<string, unknown>>).map((r) => Number(r["days_active"] ?? 0)),
    );
    const metrics = buildDeterministicMetrics({
      top_sellers: topSellers as unknown as Array<Record<string, unknown>>,
      low_stock: lowStock as unknown as Array<Record<string, unknown>>,
      top_frozen_items: topFrozen as unknown as Array<Record<string, unknown>>,
      obligations: obligations as unknown as Array<Record<string, unknown>>,
      receivables: receivables as unknown as Array<Record<string, unknown>>,
      kpis: kpis as Record<string, unknown> | null,
      portfolio,
      historicalPoints,
    });


    // توجيه ديناميكي: البيانات الحساسة تُعالج محلياً بلا أي نموذج خارجي.
    const model = pickModel(routing.tier, {
      complex: safeMessages[safeMessages.length - 1].content.length > 220,
    });
    if (!model) {
      await context.supabase.rpc("ai_record_usage", {
        _request_id: crypto.randomUUID(),
        _model: "local_deterministic",
        _input_tokens: 0, _output_tokens: 0, _cost: 0, _ms: 0,
        _feature: "assistant", _status: "local_private", _routing_tier: routing.tier, _org: "default",
      });
      return {
        answer: deterministicAnswer(metrics),
        fallback: true as const,
        routing_tier: routing.tier,
        forecast: metrics.forecast,
        structured: extractStructuredRecommendations(deterministicAnswer(metrics)),
        ungrounded_numbers: [] as number[],
      };
    }
    const hasData = !!(kpis || topSellers.length || lowStock.length || obligations.length || receivables.length || cashiers.length || topFrozen.length);

    const systemMsg = {
      role: "system" as const,
      content: [
        READ_ONLY_DIRECTIVE,
        INTERNAL_SCOPE_DIRECTIVE,
        NUMERIC_BAN_DIRECTIVE,
        "أنت مساعد ذكاء أعمال داخل «بوابة العامري الذكية». أجب بالعربية فقط، واعتمد كلياً على البيانات الداخلية المعتمدة المرفقة (الطلبات والمخزون والأسعار والعملاء).",
        hasData ? "" : "تنبيه: لا توجد بيانات داخلية معتمدة بعد — أخبر المستخدم بذلك ولا تختلق أي أرقام.",
        "قواعد صياغة التوصيات (التزم بها حرفياً):",
        "1) لا تعرض قوائم أكواد فقط. كل توصية = **مهمة إدارية بصيغة الأمر**، مثل: \"إجراء طلب شراء عاجل للصنف …\".",
        "2) للمنتجات منخفضة المخزون اذكر: اسم المنتج (وإلا SKU)، رمز SKU بين قوسين، الوحدة إن توفرت، الكمية الحالية، متوسط الطلب اليومي، الأيام المتبقية للنفاد، وسبب التوصية.",
        "3) للأصناف الأكثر مبيعاً اذكر: اسم المنتج، SKU، إجمالي الكمية، الإيراد، متوسط الطلب اليومي، وسبب اقتراح الترويج (مثل: طلب مرتفع مستقر أو ريادة إيراد).",
        "4) استخدم Markdown: عنوان قصير للمهمة ثم قائمة نقاط للتفاصيل. رتّب المهام بالأولوية (الأعاجل أولاً).",
        "5) إن كان الاسم غير متوفر اكتب \"(الاسم غير متوفر في المزامنة)\" ولا تخترع اسماً.",
        "6) لا تستخدم أي مصادر خارج البيانات المرفقة.",
        "7) البيانات تشمل: مؤشرات السيولة (kpis)، الالتزامات القادمة للموردين (obligations)، أعمار ديون العملاء (receivables)، حركة الوسطاء والصرافين (cashiers)، الأكثر مبيعاً (top_sellers)، منخفضة المخزون (low_stock)، ورأس المال المجمد (top_frozen_items). قدّم توصيات مالية وتشغيلية على كل محور عند وجود بياناته.",
        "8) الإجماليات العامة موجودة في computed_metrics: products_total = إجمالي عدد الأصناف، customers_total = عدد العملاء، sales_total_qty = إجمالي كميات المبيعات خلال فترة التحليل، sales_total_revenue = إجمالي الإيراد، low_stock_items_total = عدد الأصناف قريبة النفاد، analysis_window_months = طول فترة التحليل بالأشهر. استخدم هذه المفاتيح حصراً عند السؤال عن أي إجمالي عام، ولا تستخدم مجاميع أعلى 10 أصناف (top_sellers_total_qty) للإجابة عن إجمالي المبيعات.",
        metrics.forecast.available
          ? ""
          : `تنبيه تنبؤي: ${metrics.forecast.message} — ممنوع تقديم أي توقع مستقبلي، واذكر هذه الرسالة صراحة عند طلب التنبؤ.`,
        `المؤشرات المحسوبة مسبقاً (computed_metrics — اقتبسها كما هي): ${JSON.stringify(metrics.computed)}`,
        `البيانات (JSON): ${JSON.stringify(compactCtx)}`,
      ].filter(Boolean).join("\n"),
    };


    const startedAt = Date.now();
    const requestId = crypto.randomUUID();
    const res = await fetch(aiChatCompletionsUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages: [systemMsg, ...safeMessages],
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(`ai_gateway_failed:${res.status}:${t.slice(0, 200)}`);
    }
    const j = await res.json();
    const rawAnswer = j.choices?.[0]?.message?.content ?? "";
    // تحقق عددي: أي رقم لم يرد ضمن البيانات المحسوبة يُعلَّم كغير مؤصَّل.
    const grounding = verifyNumericGrounding(rawAnswer, metrics.allowedNumbers);
    const answer = grounding.ok
      ? rawAnswer
      : `${grounding.text}\n\n> تنبيه تدقيق: الأرقام المعلَّمة (⚠️) غير مطابقة للبيانات المحسوبة ولا يُعتد بها.`;

    // دفتر الاستهلاك: نموذج، رموز، تكلفة تقديرية، زمن التنفيذ، ومستوى التوجيه.
    const usage = j.usage ?? {};
    const inTok = Number(usage.prompt_tokens ?? 0);
    const outTok = Number(usage.completion_tokens ?? 0);
    // تسعير تقديري لنموذج gemini-2.5-flash (دولار لكل مليون رمز).
    const estimatedCost = (inTok / 1e6) * 0.3 + (outTok / 1e6) * 2.5;
    await context.supabase.rpc("ai_record_usage", {
      _request_id: requestId,
      _model: model,
      _input_tokens: inTok,
      _output_tokens: outTok,
      _cost: Number(estimatedCost.toFixed(6)),
      _ms: Date.now() - startedAt,
      _feature: "assistant",
      _status: injectionFlags.length ? "ok_sanitized" : grounding.ok ? "ok" : "ok_ungrounded",
      _routing_tier: routing.tier,
      _org: "default",
    });

    // log
    // Chat transcript write: exactly 2 rows per turn (user + assistant). Not a bulk import.
    // eslint-disable-next-line no-restricted-syntax
    await context.supabase.from("ai_assistant_messages").insert([
      { user_id: context.userId, role: "user", content: safeMessages[safeMessages.length - 1].content },
      { user_id: context.userId, role: "assistant", content: answer },
    ]);

    return {
      answer,
      fallback: false as const,
      routing_tier: routing.tier,
      forecast: metrics.forecast,
      structured: extractStructuredRecommendations(answer),
      ungrounded_numbers: grounding.ungrounded,
    };
  });
