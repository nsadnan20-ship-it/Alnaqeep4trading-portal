/**
 * المرحلة 5 — الفصل الصارم بين التحليلات الحتمية والنموذج اللغوي.
 * ---------------------------------------------------------------
 * كل رقم يُحسب هنا (أو في قاعدة البيانات) ويُمرَّر للنموذج جاهزًا.
 * النموذج ممنوع من إجراء أي عملية حسابية، وأي رقم يذكره ولم يرد في
 * مجموعة الأرقام المعتمدة يُعتبر هلوسة ويُستبعد/يُعلَّم.
 */
import { forecastGate, FORECAST_UNAVAILABLE, MIN_FORECAST_POINTS } from "./sanitize";

export const NUMERIC_BAN_DIRECTIVE = [
  "قواعد الأرقام (إلزامية):",
  "- ممنوع منعاً باتاً إجراء أي عملية حسابية (جمع/طرح/ضرب/قسمة/نِسَب/متوسطات/توقعات).",
  "- استخدم الأرقام كما وردت حرفياً في حقل computed_metrics فقط.",
  "- إذا لزم رقم غير موجود، اكتب: «الرقم غير متوفر ضمن البيانات المحسوبة» ولا تقدّره.",
].join("\n");

export interface DeterministicMetrics {
  /** أرقام محسوبة مسبقاً وجاهزة للاقتباس. */
  computed: Record<string, number | string | null>;
  /** كل الأرقام المسموح للنموذج بذكرها. */
  allowedNumbers: number[];
  /** بوابة التنبؤ. */
  forecast: { available: boolean; points: number; message: string | null };
}

const round = (n: number, d = 2) => Number(Number(n).toFixed(d));

/** جمع كل الأرقام الواردة داخل بنية بيانات (لتكوين قائمة الأرقام المعتمدة). */
export function collectNumbers(value: unknown, out: Set<number> = new Set()): Set<number> {
  if (typeof value === "number" && Number.isFinite(value)) {
    out.add(round(value));
    out.add(Math.round(value));
  } else if (Array.isArray(value)) {
    for (const v of value) collectNumbers(v, out);
  } else if (value && typeof value === "object") {
    for (const v of Object.values(value as Record<string, unknown>)) collectNumbers(v, out);
  }
  return out;
}

/**
 * بناء السياق الحتمي: مجاميع ومؤشرات تُحسب هنا مرة واحدة، لا في النموذج.
 * `historicalPoints` = عدد النقاط التاريخية المتاحة (أيام/سجلات مبيعات).
 */
export function buildDeterministicMetrics(ctx: {
  top_sellers?: Array<Record<string, unknown>>;
  low_stock?: Array<Record<string, unknown>>;
  top_frozen_items?: Array<Record<string, unknown>>;
  obligations?: Array<Record<string, unknown>>;
  receivables?: Array<Record<string, unknown>>;
  kpis?: Record<string, unknown> | null;
  /** إجماليات المحفظة (عدد الأصناف/العملاء/كميات المبيعات) محسوبة خادمياً. */
  portfolio?: Record<string, number> | null;
  historicalPoints?: number;
}): DeterministicMetrics {
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const sum = (rows: Array<Record<string, unknown>> | undefined, key: string) =>
    round((rows ?? []).reduce((a, r) => a + num(r[key]), 0));

  const computed: Record<string, number | string | null> = {
    top_sellers_count: (ctx.top_sellers ?? []).length,
    top_sellers_total_revenue: sum(ctx.top_sellers, "total_revenue"),
    top_sellers_total_qty: sum(ctx.top_sellers, "total_qty"),
    low_stock_count: (ctx.low_stock ?? []).length,
    low_stock_critical_count: (ctx.low_stock ?? []).filter(
      (r) => r["days_left"] != null && num(r["days_left"]) <= 3,
    ).length,
    frozen_items_count: (ctx.top_frozen_items ?? []).length,
    frozen_capital_total: sum(ctx.top_frozen_items, "frozen"),
    obligations_count: (ctx.obligations ?? []).length,
    obligations_total: sum(ctx.obligations, "amount"),
    receivables_count: (ctx.receivables ?? []).length,
    receivables_total: sum(ctx.receivables, "amount"),
    ...(ctx.portfolio ?? {}),
  };


  const points = Number(ctx.historicalPoints ?? 0);
  const gate = forecastGate(points);

  return {
    computed,
    allowedNumbers: Array.from(collectNumbers({ ...ctx, ...computed })),
    forecast: {
      available: gate.ok,
      points,
      message: gate.ok
        ? null
        : `${FORECAST_UNAVAILABLE} (${points}/${MIN_FORECAST_POINTS} نقطة تاريخية)`,
    },
  };
}

/* ─────────────── الاستخراج المنظَّم والتحقق العددي ─────────────── */

export interface GroundingReport {
  /** أرقام ذكرها النموذج ولا أصل لها في البيانات المحسوبة. */
  ungrounded: number[];
  /** النص بعد تعليم الأرقام غير المؤصلة. */
  text: string;
  ok: boolean;
}

const NUM_RE = /-?\d[\d,]*(?:\.\d+)?/g;

/** التحقق من أن كل رقم في إجابة النموذج مأخوذ من الأرقام المعتمدة. */
export function verifyNumericGrounding(answer: string, allowed: number[]): GroundingReport {
  const allowSet = new Set(allowed.map((n) => round(n)));
  const ungrounded: number[] = [];
  const text = answer.replace(NUM_RE, (m) => {
    const n = Number(m.replace(/,/g, ""));
    if (!Number.isFinite(n)) return m;
    // تواريخ/سنوات وأرقام ترتيبية صغيرة مسموحة (1..31، 2000..2100)
    if ((Number.isInteger(n) && n >= 0 && n <= 31) || (n >= 2000 && n <= 2100)) return m;
    if (allowSet.has(round(n)) || allowSet.has(Math.round(n))) return m;
    ungrounded.push(n);
    return `${m}⚠️`;
  });
  return { ungrounded, text, ok: ungrounded.length === 0 };
}

export interface StructuredRecommendation {
  title: string;
  details: string[];
}

/** استخراج منظَّم لتوصيات Markdown إلى بنية قابلة للعرض والتدقيق. */
export function extractStructuredRecommendations(answer: string): StructuredRecommendation[] {
  const out: StructuredRecommendation[] = [];
  let current: StructuredRecommendation | null = null;
  for (const rawLine of String(answer ?? "").split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    const heading = line.match(/^#{1,6}\s+(.*)$/) ?? line.match(/^\*\*(.+?)\*\*:?$/);
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    if (heading) {
      if (current) out.push(current);
      current = { title: heading[1].replace(/\*\*/g, "").trim(), details: [] };
    } else if (bullet && current) {
      current.details.push(bullet[1].replace(/\*\*/g, "").trim());
    } else if (bullet && !current) {
      current = { title: bullet[1].replace(/\*\*/g, "").trim(), details: [] };
    } else if (current) {
      current.details.push(line);
    }
  }
  if (current) out.push(current);
  return out;
}

/* ─────────────── التوجيه الديناميكي للنماذج ─────────────── */

/** ربط مستوى التوجيه بالنموذج المسموح — الحساس لا يخرج للخارج إطلاقاً. */
export const ROUTING_MODEL: Record<string, string | null> = {
  local_private: null, // لا نموذج خارجي: إجابة حتمية مبنية على القواعد
  server_sandbox: "google/gemini-2.5-flash",
  external: "google/gemini-2.5-pro",
};

/** اختيار النموذج حسب مستوى التوجيه وتعقيد السؤال. */
export function pickModel(tier: string, opts: { complex?: boolean } = {}): string | null {
  const base = ROUTING_MODEL[tier] ?? null;
  if (base === null) return null;
  if (tier === "server_sandbox" && !opts.complex) return "google/gemini-2.5-flash-lite";
  return base;
}

/** إجابة حتمية بالكامل (بلا نموذج) تُستخدم للبيانات الحساسة أو عند بلوغ السقف. */
export function deterministicAnswer(m: DeterministicMetrics): string {
  const c = m.computed;
  return [
    "تمت المعالجة محلياً دون تمرير أي بيانات لنموذج خارجي (بيانات حساسة).",
    "",
    "**المؤشرات المحسوبة:**",
    `- أصناف منخفضة المخزون: ${c["low_stock_count"]} (حرجة: ${c["low_stock_critical_count"]})`,
    `- أصناف راكدة برأس مال مجمّد: ${c["frozen_items_count"]} بقيمة ${c["frozen_capital_total"]}`,
    `- التزامات موردين مستحقة: ${c["obligations_count"]} بقيمة ${c["obligations_total"]}`,
    `- ذمم عملاء: ${c["receivables_count"]} بقيمة ${c["receivables_total"]}`,
    m.forecast.available ? "" : `- ${m.forecast.message}`,
  ]
    .filter(Boolean)
    .join("\n");
}
