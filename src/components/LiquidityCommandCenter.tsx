import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Banknote, Wallet, Clock, AlertOctagon, Scale,
  Sparkles, ChevronDown, ChevronUp, Users, CalendarClock, Landmark,
} from "lucide-react";
import { generateDailyLiquidityDecisions, getLatestLiquidityDecisions } from "@/lib/liquidity.functions";

const fmt = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 });
const money = (n: number | null | undefined) => `${fmt.format(Math.round(Number(n) || 0))} ر.ي`;

type Kpi = {
  cash_on_hand: number; pending_incoming: number; variance_total: number;
  obligations_7d: number; obligations_30d: number; overdue_obligations: number;
  frozen_capital: number; stagnant_capital: number; net_position_30d: number;
  receivables_total?: number; overdue_receivables?: number; receivables_30d?: number;
};
type Obl = { bucket: string; days_range: string; total_amount: number; invoice_count: number };
type Cashier = {
  cashier_code: string; cashier_name: string | null; cashier_type: string | null;
  balance: number; sent: number; received: number; pending: number; variance: number;
  last_movement: string | null;
};

/**
 * لوحة قيادة السيولة — مالية بحتة.
 * لا تعرض أي بيانات مخزون أو أصناف؛ إدارة الملفات المالية تتم في
 * «مركز البيانات المالي» المستقل عبر الزر أعلى اللوحة.
 */
/** رابط مباشر من بطاقة تحليلية إلى فرعها داخل مركز البيانات المالي. */
function FinanceBranchLink({ kind, label }: { kind: "customer_receivables" | "supplier_obligations" | "cashiers_movement"; label: string }) {
  return (
    <Link
      to="/admin/finance-data"
      search={{ kind }}
      className="mb-3 inline-flex items-center gap-2 rounded-full surface-brand px-3 h-9 text-xs font-extrabold hover:shadow-card transition"
    >
      <Landmark className="w-4 h-4 text-primary" />
      {label}
    </Link>
  );
}

export function LiquidityCommandCenter() {
  const qc = useQueryClient();
  const [openPanel, setOpenPanel] = useState<null | "cash" | "pending" | "obligations" | "overdue" | "net" | "receivables" | "overdueRec">(null);

  const kpisQ = useQuery({
    queryKey: ["liq-kpis"],
    queryFn: async () => (await supabase.rpc("ai_liquidity_kpis")).data?.[0] as Kpi | undefined,
  });
  const oblQ = useQuery({
    queryKey: ["liq-obligations"],
    queryFn: async () => (await supabase.rpc("ai_upcoming_obligations")).data as Obl[] | null,
  });
  const cashQ = useQuery({
    queryKey: ["liq-cashiers"],
    queryFn: async () => (await supabase.rpc("ai_cashiers_summary")).data as Cashier[] | null,
  });

  const latestDecisionsFn = useServerFn(getLatestLiquidityDecisions);
  const decisionsQ = useQuery({
    queryKey: ["liq-decisions"],
    queryFn: () => latestDecisionsFn(),
  });

  const genFn = useServerFn(generateDailyLiquidityDecisions);
  const genMut = useMutation({
    mutationFn: () => genFn(),
    onSuccess: () => {
      toast.success("تم توليد قرارات اليوم");
      qc.invalidateQueries({ queryKey: ["liq-decisions"] });
    },
    onError: (e: any) => toast.error(e?.message || "تعذّر توليد القرارات"),
  });

  const kpis = kpisQ.data;
  const hasKpis = !!kpis;
  const obl = oblQ.data ?? [];
  const cashiers = (cashQ.data ?? []).filter((c) => c.cashier_code);
  const overdueBucket = obl.find((o) => o.bucket === "overdue");
  const d7Bucket = obl.find((o) => o.bucket === "d7");
  const d15Bucket = obl.find((o) => o.bucket === "d15");
  const d30Bucket = obl.find((o) => o.bucket === "d30");
  const obligations7d = (overdueBucket?.total_amount ?? 0) + (d7Bucket?.total_amount ?? 0);
  const obligations30d = obligations7d + (d15Bucket?.total_amount ?? 0) + (d30Bucket?.total_amount ?? 0);

  const kpiCards = [
    { key: "cash" as const, icon: Wallet, label: "السيولة المتاحة", value: kpis?.cash_on_hand, tone: "emerald", hint: "رصيد الوسطاء الصرافين" },
    { key: "pending" as const, icon: Clock, label: "قيد التحصيل", value: kpis?.pending_incoming, tone: "sky", hint: "حوالات معلقة" },
    { key: "receivables" as const, icon: Users, label: "ديون العملاء", value: kpis?.receivables_total ?? 0, tone: "sky", hint: "إجمالي مستحقات" },
    { key: "overdueRec" as const, icon: AlertOctagon, label: "متأخر التحصيل", value: kpis?.overdue_receivables ?? 0, tone: "red", hint: "تجاوز الاستحقاق" },
    { key: "obligations" as const, icon: CalendarClock, label: "مستحق 30 يوم", value: kpis?.obligations_30d ?? obligations30d, tone: "amber", hint: "التزامات موردين" },
    { key: "overdue" as const, icon: AlertOctagon, label: "متأخر السداد", value: kpis?.overdue_obligations, tone: "red", hint: "تجاوز تاريخ الاستحقاق" },
    { key: "net" as const, icon: Scale, label: "صافي المركز 30 يوم", value: kpis?.net_position_30d, tone: (Number(kpis?.net_position_30d ?? 0) >= 0 ? "emerald" : "red"), hint: "سيولة + تحصيل − التزامات" },
  ];

  // لوحة ألوان مالية موحّدة مع هوية التطبيق (فيروزي/بترولي) + إشارات الحالة.
  const toneClasses: Record<string, string> = {
    emerald: "from-brand-700 to-brand-500",
    sky: "from-brand-500 to-brand-300",
    amber: "from-amber-500 to-amber-600",
    red: "from-rose-600 to-red-700",
  };


  const decisions = decisionsQ.data?.decisions ?? [];
  const generatedAt = decisionsQ.data?.generated_at;

  const prioColor: Record<string, string> = {
    critical: "bg-red-100 text-red-900 border-red-300",
    high: "bg-amber-100 text-amber-900 border-amber-300",
    medium: "bg-blue-100 text-blue-900 border-blue-300",
  };
  const catLabel: Record<string, string> = {
    liquidity: "سيولة", inventory: "مخزون", purchasing: "شراء", collection: "تحصيل", operations: "تشغيل",
  };

  return (
    <div className="space-y-4" dir="rtl">
      {/* Header */}
      <div className="header-gradient-strong rounded-2xl p-5 shadow-soft">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-2xl font-extrabold flex items-center gap-2">
              <Banknote className="w-6 h-6" /> لوحة قيادة السيولة التنفيذية
            </h2>
            <p className="opacity-80 text-sm mt-1">
              مؤشرات مالية لحظية + قرارات ذكاء اصطناعي يومية — الحركة المالية فقط (بدون مخزون أو أصناف)
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Link
              to="/admin/finance-data"
              search={{ kind: undefined }}
              className="h-10 px-4 rounded-lg bg-white text-brand-900 hover:bg-white/90 font-extrabold text-sm flex items-center gap-2 shadow-card ring-1 ring-white/50 transition-all hover:scale-[1.02]"
            >
              <Landmark className="w-4 h-4" />
              مركز البيانات المالي
            </Link>
            <button
              onClick={() => genMut.mutate()}
              disabled={genMut.isPending || !hasKpis}
              className="h-10 px-4 rounded-lg bg-white/20 hover:bg-white/30 text-white font-bold text-sm flex items-center gap-2 disabled:opacity-50"
            >
              <Sparkles className={`w-4 h-4 ${genMut.isPending ? "animate-pulse" : ""}`} />
              {genMut.isPending ? "جارٍ التحليل..." : "توليد قرارات اليوم"}
            </button>
          </div>
        </div>
      </div>

      {!hasKpis && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900">
          لا توجد بيانات مالية بعد. افتح «مركز البيانات المالي» واستورد ملفات: ديون العملاء، التزامات الموردين، وحركة البنوك والصرافين.
        </div>

      )}

      {/* KPI grid */}
      {hasKpis && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2">
          {kpiCards.map((k) => {
            const Icon = k.icon;
            const active = openPanel === k.key;
            return (
              <button
                key={k.key}
                onClick={() => setOpenPanel(active ? null : k.key)}
                className={`text-right p-3 rounded-xl bg-gradient-to-br ${toneClasses[k.tone]} text-white shadow hover:shadow-lg transition-all ${active ? "ring-4 ring-white/40 scale-[1.02]" : ""}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <Icon className="w-4 h-4 opacity-80" />
                  {active ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </div>
                <div className="text-[11px] opacity-90 leading-tight">{k.label}</div>
                <div className="font-bold text-sm mt-1 leading-tight">{money(k.value)}</div>
                <div className="text-[10px] opacity-70 mt-0.5">{k.hint}</div>
              </button>
            );
          })}
        </div>
      )}

      {/* Drill-down panel */}
      {openPanel && (
        <div className="surface-brand rounded-xl p-4 shadow-card animate-in fade-in slide-in-from-top-2 duration-200">
          {openPanel === "cash" || openPanel === "pending" ? (
            <div>
              <div className="font-bold mb-2 flex items-center gap-2"><Users className="w-4 h-4" /> الوسطاء والصرافين</div>
              <FinanceBranchLink kind="cashiers_movement" label="فتح ملفات البنوك والصرافين" />
              {cashiers.length === 0 ? (
                <div className="text-sm text-muted-foreground text-center py-4">لا توجد بيانات وسطاء. استورد تقرير «حركة الوسطاء».</div>
              ) : (
                <div className="overflow-auto max-h-80">
                  <table className="w-full text-xs">
                    <thead className="bg-muted sticky top-0"><tr>
                      <th className="p-2 text-right">الكود</th>
                      <th className="p-2 text-right">الاسم</th>
                      <th className="p-2 text-right">النوع</th>
                      <th className="p-2 text-right">الرصيد</th>
                      <th className="p-2 text-right">مرسل</th>
                      <th className="p-2 text-right">مستلم</th>
                      <th className="p-2 text-right">معلق</th>
                      <th className="p-2 text-right">فروقات</th>
                    </tr></thead>
                    <tbody>
                      {cashiers.map((c) => (
                        <tr key={c.cashier_code} className={`border-t ${Number(c.variance) !== 0 ? "bg-red-50" : ""}`}>
                          <td className="p-2 font-mono">{c.cashier_code}</td>
                          <td className="p-2">{c.cashier_name || "—"}</td>
                          <td className="p-2">{c.cashier_type === "broker" ? "وسيط" : "صراف"}</td>
                          <td className="p-2 font-bold">{money(c.balance)}</td>
                          <td className="p-2">{money(c.sent)}</td>
                          <td className="p-2">{money(c.received)}</td>
                          <td className="p-2 text-sky-700">{money(c.pending)}</td>
                          <td className={`p-2 ${Number(c.variance) !== 0 ? "text-red-700 font-bold" : ""}`}>{money(c.variance)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : openPanel === "obligations" || openPanel === "overdue" ? (
            <div>
              <div className="font-bold mb-3 flex items-center gap-2"><CalendarClock className="w-4 h-4" /> الالتزامات القادمة للموردين</div>
              <FinanceBranchLink kind="supplier_obligations" label="فتح ملفات التزامات الموردين" />
              {obl.length === 0 ? (
                <div className="text-sm text-muted-foreground text-center py-4">لا توجد بيانات التزامات. استورد تقرير «التزامات الموردين».</div>
              ) : (
                <div className="grid md:grid-cols-4 gap-2">
                  {obl.map((o) => (
                    <div key={o.bucket} className={`p-3 rounded-lg border ${o.bucket === "overdue" ? "bg-red-50 border-red-200" : "bg-muted/30"}`}>
                      <div className="text-xs text-muted-foreground">{o.days_range}</div>
                      <div className="font-bold text-lg">{money(o.total_amount)}</div>
                      <div className="text-[11px] text-muted-foreground">{o.invoice_count} فاتورة</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div>
              <div className="font-bold mb-3 flex items-center gap-2">
                <Users className="w-4 h-4" />
                {openPanel === "net" ? "مكوّنات صافي المركز المالي (30 يوم)" : "ذمم العملاء المستحقة"}
              </div>
              <div className="grid md:grid-cols-4 gap-2 text-sm">
                <div className="p-3 rounded-lg border bg-muted/30">
                  <div className="text-xs text-muted-foreground">السيولة المتاحة</div>
                  <div className="font-bold">{money(kpis?.cash_on_hand)}</div>
                </div>
                <div className="p-3 rounded-lg border bg-muted/30">
                  <div className="text-xs text-muted-foreground">قيد التحصيل</div>
                  <div className="font-bold">{money(kpis?.pending_incoming)}</div>
                </div>
                <div className="p-3 rounded-lg border bg-muted/30">
                  <div className="text-xs text-muted-foreground">إجمالي ذمم العملاء</div>
                  <div className="font-bold">{money(kpis?.receivables_total ?? 0)}</div>
                </div>
                <div className="p-3 rounded-lg border bg-red-50 border-red-200">
                  <div className="text-xs text-muted-foreground">متأخر التحصيل</div>
                  <div className="font-bold text-red-700">{money(kpis?.overdue_receivables ?? 0)}</div>
                </div>
              </div>
              <div className="mt-3">
                <FinanceBranchLink kind="customer_receivables" label="فتح ملفات ديون العملاء" />
              </div>
            </div>
          )}

        </div>
      )}

      {/* Daily AI decisions */}
      <div className="bg-white border rounded-2xl overflow-hidden">
        <div className="card-header-gradient px-4 py-3 flex items-center justify-between flex-wrap gap-2">
          <div className="font-bold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            قرارات السيولة اليومية (أهم 5)
          </div>
          <div className="text-xs text-muted-foreground">
            {generatedAt ? `آخر تحديث: ${new Date(generatedAt).toLocaleString("ar-EG")}` : "لم تُولّد بعد"}
          </div>
        </div>
        {decisions.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted-foreground">
            {decisionsQ.isLoading ? "جارٍ التحميل..." : "اضغط «توليد قرارات اليوم» لتحليل السيولة."}
          </div>
        ) : (
          <div className="divide-y">
            {decisions.map((d, i) => (
              <div key={i} className="p-4 hover:bg-muted/30 transition-colors">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-sm shrink-0">
                    {i + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border font-bold ${prioColor[d.priority] || prioColor.medium}`}>
                        {d.priority === "critical" ? "عاجل" : d.priority === "high" ? "عالٍ" : "متوسط"}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {catLabel[d.category] || d.category}
                      </span>
                      {d.reference && (
                        <span className="text-[10px] font-mono text-muted-foreground">{d.reference}</span>
                      )}
                      {Number(d.impact_yer) > 0 && (
                        <span className="text-xs font-bold text-emerald-700">
                          أثر متوقع: {money(d.impact_yer)}
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-sm">{d.title}</div>
                    <div className="text-sm text-slate-700 mt-1">{d.action}</div>
                    {d.reasoning && (
                      <div className="text-xs text-muted-foreground mt-1 border-r-2 border-violet-300 pr-2">
                        {d.reasoning}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
