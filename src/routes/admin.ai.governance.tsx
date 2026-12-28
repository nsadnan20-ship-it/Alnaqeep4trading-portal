import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import {
  BadgeCheck, Ban, Brain, Gauge, PlayCircle, RefreshCw, ShieldCheck, Wallet,
} from "lucide-react";
import {
  getAiGovernance, runRuleEngine, decideActionCard, updateAiQuota,
} from "@/lib/ai/governance.functions";

export const Route = createFileRoute("/admin/ai/governance")({
  head: () => ({ meta: [{ title: "حوكمة الذكاء الاصطناعي | لوحة التحكم" }] }),
  component: AiGovernance,
});

const SEVERITY_STYLE: Record<string, string> = {
  critical: "border-destructive/50 bg-destructive/10",
  high: "border-amber-500/50 bg-amber-500/10",
  medium: "border-primary/40 bg-primary/5",
  low: "border-muted bg-muted/30",
};

const CATEGORY_LABEL: Record<string, string> = {
  stock: "مخزون",
  stagnant: "ركود",
  margin: "هامش ربح",
  debt: "ديون",
};

function AiGovernance() {
  const qc = useQueryClient();
  const load = useServerFn(getAiGovernance);
  const runRules = useServerFn(runRuleEngine);
  const decide = useServerFn(decideActionCard);
  const saveQuota = useServerFn(updateAiQuota);
  const [tab, setTab] = useState<"cards" | "ledger" | "policy">("cards");
  const [statusFilter, setStatusFilter] = useState<"open" | "all">("open");

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["ai-governance"],
    queryFn: () => load({ data: undefined as never }),
    refetchInterval: 60_000,
  });

  const rulesMut = useMutation({
    mutationFn: () => runRules({ data: undefined as never }),
    onSuccess: (r) => {
      const total = r.rules.reduce((s, x) => s + Number(x.cards_created ?? 0), 0);
      toast.success(total ? `محرك القواعد أنشأ ${total} بطاقة توصية` : "لا توصيات جديدة — كل القواعد مستقرة");
      void qc.invalidateQueries({ queryKey: ["ai-governance"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const decideMut = useMutation({
    mutationFn: (v: { id: string; status: "done" | "dismissed" }) => decide({ data: v }),
    onSuccess: () => {
      toast.success("تم تحديث حالة البطاقة");
      void qc.invalidateQueries({ queryKey: ["ai-governance"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const quota = data?.quota ?? null;
  const cards = (data?.cards ?? []).filter((c) => statusFilter === "all" || c.status === "open");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-primary" /> حوكمة الذكاء الاصطناعي
        </h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => rulesMut.mutate()}
            disabled={rulesMut.isPending}
            className="h-9 px-3 rounded-md bg-primary text-primary-foreground hover:opacity-90 flex items-center gap-1 text-sm disabled:opacity-60"
          >
            <PlayCircle className="w-4 h-4" /> تشغيل محرك القواعد
          </button>
          <button onClick={() => refetch()} className="h-9 px-3 rounded-md border hover:bg-muted flex items-center gap-1 text-sm">
            <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} /> تحديث
          </button>
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        كل الأرقام تُحسب برمجياً داخل قاعدة البيانات، ودور النموذج يقتصر على التفسير والصياغة. التنبيهات تصدر من محرك
        قواعد مستقل بشروط صريحة، وكل توصية تُعرض ببطاقة تحمل سبب التوصية ومصدر الأرقام وطريقة الحساب ودرجة الثقة.
      </p>

      {/* ملخص الميزانية */}
      <div className="grid gap-3 sm:grid-cols-3">
        <QuotaCard
          icon={<Wallet className="w-4 h-4" />}
          label="استهلاك اليوم"
          value={`${(quota?.daily_cost ?? 0).toFixed(4)} / ${(quota?.daily_limit ?? 0).toFixed(2)}`}
          pct={quota?.daily_pct ?? 0}
        />
        <QuotaCard
          icon={<Gauge className="w-4 h-4" />}
          label="استهلاك الشهر"
          value={`${(quota?.monthly_cost ?? 0).toFixed(4)} / ${(quota?.monthly_limit ?? 0).toFixed(2)}`}
          pct={quota?.monthly_pct ?? 0}
        />
        <div className={`rounded-lg border p-3 ${quota?.blocked ? "border-destructive/50 bg-destructive/10" : "bg-card"}`}>
          <div className="text-xs text-muted-foreground flex items-center gap-1"><Brain className="w-4 h-4" /> حالة الخدمة</div>
          <div className="mt-1 font-bold">
            {quota?.blocked ? "متوقفة — تحويل للقواعد الثابتة" : "تعمل ضمن الميزانية"}
          </div>
          <div className="text-xs text-muted-foreground mt-1">طلبات اليوم: {quota?.requests_today ?? 0}</div>
        </div>
      </div>

      <div className="flex gap-2 border-b">
        {([["cards", "بطاقات التوصيات"], ["ledger", "دفتر الاستهلاك"], ["policy", "سياسة التوجيه والسقوف"]] as const).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-3 py-2 text-sm border-b-2 -mb-px ${tab === k ? "border-primary font-bold" : "border-transparent text-muted-foreground"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">جارِ التحميل…</p>}

      {tab === "cards" && (
        <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={statusFilter === "all"} onChange={(e) => setStatusFilter(e.target.checked ? "all" : "open")} />
            عرض البطاقات المُغلقة أيضاً
          </label>
          {cards.length === 0 && !isLoading && (
            <p className="text-sm text-muted-foreground">لا توجد بطاقات — شغّل محرك القواعد لتوليد التوصيات.</p>
          )}
          <div className="grid gap-3 lg:grid-cols-2">
            {cards.map((c) => (
              <article key={c.id} className={`rounded-lg border p-3 space-y-2 ${SEVERITY_STYLE[c.severity] ?? "bg-card"}`}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold leading-6">{c.title}</h3>
                  <span className="text-[11px] rounded px-2 py-0.5 border shrink-0">
                    {CATEGORY_LABEL[c.category] ?? c.category} · {c.origin === "rule" ? "قاعدة" : "ذكاء"}
                  </span>
                </div>
                <dl className="text-xs space-y-1">
                  <Row label="لماذا" value={c.why} />
                  <Row label="طريقة الحساب" value={c.calculation} />
                  <Row label="المؤشرات المصدرية" value={JSON.stringify(c.source_metrics)} mono />
                  <Row label="معرّف اللقطة" value={c.snapshot_id ?? "—"} mono />
                  <Row label="درجة الثقة" value={`${Math.round(Number(c.confidence) * 100)}%`} />
                  <Row label="الأثر المتوقع" value={c.expected_impact} />
                </dl>
                <div className="flex flex-wrap gap-2 pt-1">
                  {(c.actions as Array<{ key: string; label: string }>).map((a) => (
                    <button
                      key={a.key}
                      onClick={() =>
                        a.key === "dismiss"
                          ? decideMut.mutate({ id: c.id, status: "dismissed" })
                          : decideMut.mutate({ id: c.id, status: "done" })
                      }
                      disabled={c.status !== "open" || decideMut.isPending}
                      className="h-8 px-3 rounded-md border text-xs hover:bg-background disabled:opacity-50 flex items-center gap-1"
                    >
                      {a.key === "dismiss" ? <Ban className="w-3.5 h-3.5" /> : <BadgeCheck className="w-3.5 h-3.5" />}
                      {a.label}
                    </button>
                  ))}
                  {c.status !== "open" && (
                    <span className="text-xs text-muted-foreground self-center">
                      الحالة: {c.status === "done" ? "منفَّذة" : "متجاهَلة"}
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {tab === "ledger" && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="p-2 text-right">التاريخ</th>
                <th className="p-2 text-right">الميزة</th>
                <th className="p-2 text-right">النموذج</th>
                <th className="p-2 text-center">مدخلة</th>
                <th className="p-2 text-center">مخرجة</th>
                <th className="p-2 text-center">التكلفة</th>
                <th className="p-2 text-center">الزمن (م.ث)</th>
                <th className="p-2 text-center">التوجيه</th>
              </tr>
            </thead>
            <tbody>
              {(data?.ledger ?? []).map((r) => (
                <tr key={r.ledger_id} className="border-t">
                  <td className="p-2 whitespace-nowrap">{new Date(r.created_at).toLocaleString("ar")}</td>
                  <td className="p-2">{r.feature}</td>
                  <td className="p-2 font-mono text-xs">{r.model_name}</td>
                  <td className="p-2 text-center">{r.input_tokens}</td>
                  <td className="p-2 text-center">{r.output_tokens}</td>
                  <td className="p-2 text-center">{Number(r.estimated_cost).toFixed(5)}</td>
                  <td className="p-2 text-center">{r.execution_time_ms}</td>
                  <td className="p-2 text-center text-xs">{r.routing_tier}</td>
                </tr>
              ))}
              {(data?.ledger ?? []).length === 0 && !isLoading && (
                <tr><td colSpan={8} className="p-4 text-center text-muted-foreground">لا استهلاك مسجّل بعد.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "policy" && quota && (
        <QuotaForm
          initial={quota}
          onSave={async (v) => {
            try {
              await saveQuota({ data: v });
              toast.success("تم تحديث سقوف الاستهلاك");
              void qc.invalidateQueries({ queryKey: ["ai-governance"] });
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}
        />
      )}
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex gap-2">
      <dt className="text-muted-foreground shrink-0">{label}:</dt>
      <dd className={mono ? "font-mono break-all" : "break-words"}>{value}</dd>
    </div>
  );
}

function QuotaCard({ icon, label, value, pct }: { icon: React.ReactNode; label: string; value: string; pct: number }) {
  const clamped = Math.min(100, Math.max(0, pct));
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="text-xs text-muted-foreground flex items-center gap-1">{icon} {label}</div>
      <div className="mt-1 font-bold">{value}</div>
      <div className="h-2 rounded bg-muted mt-2 overflow-hidden">
        <div
          className={`h-full ${clamped >= 100 ? "bg-destructive" : clamped >= 80 ? "bg-amber-500" : "bg-primary"}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      <div className="text-xs text-muted-foreground mt-1">{clamped.toFixed(1)}%</div>
    </div>
  );
}

function QuotaForm({
  initial,
  onSave,
}: {
  initial: { daily_limit: number; monthly_limit: number; per_request_token_limit: number };
  onSave: (v: { daily_cost_limit: number; monthly_cost_limit: number; per_request_token_limit: number; enabled: boolean }) => void;
}) {
  const [daily, setDaily] = useState(String(initial.daily_limit));
  const [monthly, setMonthly] = useState(String(initial.monthly_limit));
  const [tokens, setTokens] = useState(String(initial.per_request_token_limit));
  const [enabled, setEnabled] = useState(true);

  return (
    <div className="space-y-4">
      <div className="rounded-lg border p-3 text-sm space-y-2 bg-card">
        <h3 className="font-bold">سياسة توجيه البيانات</h3>
        <ul className="list-disc pr-5 space-y-1 text-muted-foreground">
          <li>البيانات الحساسة (هوية العميل، الهاتف، الأكواد الشخصية) ⇐ نموذج محلي/خاص فقط، لا تخرج للخارج.</li>
          <li>البيانات المجمّعة غير الحساسة ⇐ رملة الخادم (Server LLM Sandbox).</li>
          <li>البيانات العامة مجهولة الهوية ⇐ خدمات خارجية بموافقة صريحة فقط.</li>
          <li>خط التنقية قبل النموذج: استخراج ⇐ تجريد ⇐ كشف أنماط الحقن ⇐ استخلاص منظّم ⇐ بناء سياق حسابي.</li>
        </ul>
      </div>

      <div className="rounded-lg border p-3 space-y-3 bg-card">
        <h3 className="font-bold text-sm">سقوف الاستهلاك</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="السقف اليومي (تكلفة)" value={daily} onChange={setDaily} />
          <Field label="السقف الشهري (تكلفة)" value={monthly} onChange={setMonthly} />
          <Field label="سقف الرموز للطلب الواحد" value={tokens} onChange={setTokens} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          تفعيل الحظر التلقائي عند بلوغ السقف (التحويل للتوصيات المبنية على القواعد)
        </label>
        <button
          onClick={() =>
            onSave({
              daily_cost_limit: Number(daily) || 0,
              monthly_cost_limit: Number(monthly) || 0,
              per_request_token_limit: Number(tokens) || 20000,
              enabled,
            })
          }
          className="h-9 px-4 rounded-md bg-primary text-primary-foreground text-sm hover:opacity-90"
        >
          حفظ السقوف
        </button>
      </div>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="text-sm space-y-1 block">
      <span className="text-muted-foreground text-xs">{label}</span>
      <input
        type="number"
        inputMode="decimal"
        value={value}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => onChange(e.target.value)}
        className="w-full border rounded-md h-9 px-3 bg-background"
      />
    </label>
  );
}
