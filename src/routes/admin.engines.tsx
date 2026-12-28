import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Cpu, Upload, DollarSign, Brain, CheckCircle2, AlertTriangle, ArrowLeft } from "lucide-react";
import { useSystemConfig } from "@/lib/config/system-config";

export const Route = createFileRoute("/admin/engines")({
  head: () => ({
    meta: [
      { title: "لوحة إدارة المحركات | بوابة العامري الذكية" },
      { name: "description", content: "حالة محرك الاستيراد الذكي ومحرك التسعير ومنصة الذكاء الاصطناعي في مكان واحد." },
      { property: "og:title", content: "لوحة إدارة المحركات" },
      { property: "og:description", content: "مراقبة محركات الاستيراد والتسعير والذكاء الاصطناعي." },
    ],
  }),
  component: EnginesPanel,
});

/**
 * لوحة إدارة المحركات (بند 9) — عرض موحّد لحالة:
 * محرك الاستيراد الذكي · محرك التسعير الذكي · منصة الذكاء الاصطناعي.
 * قراءة فقط: كل إجراء يُنفَّذ من شاشته المخصّصة (لا تكرار للمنطق).
 */
function EnginesPanel() {
  const { config } = useSystemConfig();

  const { data } = useQuery({
    queryKey: ["engines-status"],
    refetchInterval: 60000,
    queryFn: async () => {
      const [jobs, rules, locked, priceLog, batches, alerts] = await Promise.all([
        supabase.from("import_jobs").select("id,status,table_name,rows_inserted,rows_updated,rows_failed,created_at").order("created_at", { ascending: false }).limit(5),
        supabase.from("pricing_rules").select("id", { count: "exact", head: true }).eq("is_active", true),
        supabase.from("product_prices").select("id", { count: "exact", head: true }).eq("is_locked", true),
        supabase.from("price_change_log").select("created_at,source").order("created_at", { ascending: false }).limit(1),
        supabase.from("ai_sync_batches").select("id,data_type,rows_count,created_at").order("created_at", { ascending: false }).limit(3),
        supabase.from("ai_alerts").select("id", { count: "exact", head: true }).is("resolved_at", null),
      ]);
      return {
        jobs: jobs.data ?? [],
        activeRules: rules.count ?? 0,
        lockedPrices: locked.count ?? 0,
        lastPriceChange: priceLog.data?.[0] ?? null,
        batches: batches.data ?? [],
        openAlerts: alerts.count ?? 0,
      };
    },
  });

  const lastJob = data?.jobs?.[0] as any;

  return (
    <div className="space-y-4">
      <header className="flex items-center gap-2">
        <Cpu className="w-5 h-5 text-primary" />
        <div>
          <h1 className="text-lg font-extrabold">لوحة إدارة المحركات</h1>
          <p className="text-xs text-muted-foreground">حالة محركات الاستيراد والتسعير والذكاء الاصطناعي — مصدر واحد للحقيقة.</p>
        </div>
      </header>

      <div className="grid gap-3 md:grid-cols-3">
        {/* محرك الاستيراد */}
        <EngineCard
          title="محرك الاستيراد الذكي"
          icon={<Upload className="w-4 h-4" />}
          to="/admin/import"
          healthy={!lastJob || lastJob.status !== "failed"}
          lines={[
            ["حجم الدفعة", String(config.import.largeFile.chunkSize)],
            ["أقصى عدد صفوف", String(config.import.largeFile.maxRows)],
            ["محاولات الإعادة", String(config.import.largeFile.retryAttempts)],
            ["آخر مهمة", lastJob ? `${lastJob.table_name} · ${lastJob.status}` : "لا يوجد"],
          ]}
        />
        {/* محرك التسعير */}
        <EngineCard
          title="محرك التسعير الذكي"
          icon={<DollarSign className="w-4 h-4" />}
          to="/admin/pricing"
          healthy
          lines={[
            ["قواعد فعّالة", String(data?.activeRules ?? 0)],
            ["أسعار مقفلة يدويًا", String(data?.lockedPrices ?? 0)],
            ["المرجع", "السعر الأساسي"],
            ["آخر تغيير سعر", data?.lastPriceChange ? new Date((data.lastPriceChange as any).created_at).toLocaleString("ar") : "لا يوجد"],
          ]}
        />
        {/* منصة الذكاء */}
        <EngineCard
          title="منصة الذكاء الاصطناعي"
          icon={<Brain className="w-4 h-4" />}
          to="/admin/ai"
          healthy={(data?.openAlerts ?? 0) === 0}
          lines={[
            ["تنبيهات مفتوحة", String(data?.openAlerts ?? 0)],
            ["آخر دفعة بيانات", data?.batches?.[0] ? `${(data.batches[0] as any).data_type}` : "لا يوجد"],
            ["نطاق التحليل", "البيانات الداخلية المعتمدة"],
          ]}
        />
      </div>

      <section className="rounded-2xl border bg-card overflow-hidden">
        <div className="p-4 border-b font-bold flex items-center justify-between">
          <span>آخر مهام الاستيراد</span>
          <Link to="/admin/import-logs" className="text-xs text-primary font-semibold flex items-center gap-1">
            سجل الاستيراد <ArrowLeft className="w-3.5 h-3.5" />
          </Link>
        </div>
        <div className="divide-y text-sm">
          {(data?.jobs ?? []).map((j: any) => (
            <div key={j.id} className="p-3 flex items-center justify-between gap-3 flex-wrap">
              <div>
                <div className="font-semibold">{j.table_name}</div>
                <div className="text-xs text-muted-foreground">{new Date(j.created_at).toLocaleString("ar")}</div>
              </div>
              <div className="text-xs text-muted-foreground">
                +{j.rows_inserted} / ~{j.rows_updated} / ✗{j.rows_failed}
              </div>
              <span className="text-[10px] font-bold rounded-full border px-2 py-0.5">{j.status}</span>
            </div>
          ))}
          {!data?.jobs?.length && <div className="p-8 text-center text-muted-foreground text-sm">لا توجد مهام استيراد بعد</div>}
        </div>
      </section>
    </div>
  );
}

function EngineCard({
  title, icon, to, healthy, lines,
}: {
  title: string;
  icon: React.ReactNode;
  to: string;
  healthy: boolean;
  lines: [string, string][];
}) {
  return (
    <div className="rounded-2xl border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="font-bold flex items-center gap-2 text-sm">
          <span className="text-primary">{icon}</span> {title}
        </div>
        {healthy
          ? <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          : <AlertTriangle className="w-4 h-4 text-amber-500" />}
      </div>
      <dl className="space-y-1 text-xs">
        {lines.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="font-semibold truncate">{v}</dd>
          </div>
        ))}
      </dl>
      <Link to={to as any} className="inline-flex items-center gap-1 text-xs font-bold text-primary">
        فتح الشاشة <ArrowLeft className="w-3.5 h-3.5" />
      </Link>
    </div>
  );
}
