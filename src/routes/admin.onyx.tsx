import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { toggleOnyxEnabled, rotateOnyxApiKey, getOnyxHealth, getOnyxReconciliation } from "@/lib/onyx-admin.functions";
import { ONYX_HEALTH_LABEL } from "@/lib/integrations/onyx/onyx.service";
import { FRESHNESS_LABEL } from "@/lib/ai/thresholds";
import { toast } from "sonner";
import { Copy, KeyRound, Power, RefreshCcw, ShieldCheck, Link2 } from "lucide-react";
import { OnyxSandbox } from "@/components/onyx/OnyxSandbox";

export const Route = createFileRoute("/admin/onyx")({
  head: () => ({ meta: [{ title: "ربط Onyx | بوابة العامري" }] }),
  component: OnyxPage,
});

function OnyxPage() {
  const qc = useQueryClient();
  const [freshKey, setFreshKey] = useState<string | null>(null);

  const cfg = useQuery({
    queryKey: ["onyx-config"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("onyx_config")
        .select("id, enabled, api_key_hash, last_rotated_at, updated_at")
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const logs = useQuery({
    queryKey: ["onyx-logs"],
    refetchInterval: 30000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("onyx_sync_log")
        .select("id, dataset, status, rows_received, rows_written, source_ip, error_message, created_at")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

  const toggleFn = useServerFn(toggleOnyxEnabled);
  const healthFn = useServerFn(getOnyxHealth);
  const reconcileFn = useServerFn(getOnyxReconciliation);

  const health = useQuery({ queryKey: ["onyx-health"], queryFn: () => healthFn(), refetchInterval: 60000 });
  const reconcile = useQuery({ queryKey: ["onyx-reconcile"], queryFn: () => reconcileFn() });

  const rotateFn = useServerFn(rotateOnyxApiKey);

  const toggle = useMutation({
    mutationFn: (enabled: boolean) => toggleFn({ data: { enabled } }),
    onSuccess: (r) => {
      toast.success(r.enabled ? "تم تفعيل ربط Onyx" : "تم إيقاف ربط Onyx");
      qc.invalidateQueries({ queryKey: ["onyx-config"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "فشل التحديث"),
  });

  const rotate = useMutation({
    mutationFn: () => rotateFn(),
    onSuccess: (r: any) => {
      setFreshKey(r.api_key);
      toast.success("تم توليد مفتاح API جديد — انسخه الآن، لن يظهر مرة أخرى");
      qc.invalidateQueries({ queryKey: ["onyx-config"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "فشل توليد المفتاح"),
  });

  const enabled = !!cfg.data?.enabled;
  const hasKey = !!cfg.data?.api_key_hash;

  const ingestUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/public/onyx/ingest`
      : "/api/public/onyx/ingest";

  const samplePayload = `{
  "dataset": "products",
  "period_start": "2026-01-01",
  "period_end": "2026-06-30",
  "notes": "weekly manual sync",
  "rows": [
    { "sku": "1001", "name": "أرز بسمتي", "unit": "كيس", "category": "حبوب", "price": 3500, "cost": 3000 }
  ]
}`;

  const copy = async (text: string, label = "تم النسخ") => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(label);
    } catch {
      toast.error("تعذّر النسخ");
    }
  };

  return (
    <div className="space-y-4" dir="rtl">
      <div className="flex items-center gap-2">
        <Link2 className="w-5 h-5 text-primary" />
        <h2 className="text-xl font-bold">ربط Onyx Pro (معزول)</h2>
      </div>

      <OnyxSandbox />

      <div className="rounded-xl border bg-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Power className={`w-5 h-5 ${enabled ? "text-emerald-600" : "text-muted-foreground"}`} />
            <div>
              <div className="font-bold">حالة الربط</div>
              <div className="text-xs text-muted-foreground">
                {enabled ? "مفعّل — يمكن استقبال البيانات من Onyx" : "متوقف — كل الطلبات مرفوضة"}
              </div>
            </div>
          </div>
          <button
            onClick={() => toggle.mutate(!enabled)}
            disabled={toggle.isPending || cfg.isLoading}
            className={`px-4 h-10 rounded-lg font-semibold text-sm ${
              enabled ? "bg-destructive text-destructive-foreground" : "bg-primary text-primary-foreground"
            }`}
          >
            {enabled ? "إيقاف الربط" : "تفعيل الربط"}
          </button>
        </div>
        <div className="text-xs text-muted-foreground">
          الإيقاف يعمل كـ Kill Switch فوري بدون حذف أي بيانات أو كود.
        </div>
      </div>

      <div className="rounded-xl border bg-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-primary" />
          <div className="font-bold">مفتاح API</div>
          {hasKey && (
            <span className="text-[10px] bg-emerald-100 text-emerald-700 rounded-full px-2 py-0.5">
              مُهيَّأ
            </span>
          )}
        </div>
        <div className="text-xs text-muted-foreground">
          يُخزَّن مجزّأً (SHA-256) فقط. عند التوليد يظهر مرة واحدة — انسخه فورًا وضعه في خدمة Onyx.
          {cfg.data?.last_rotated_at && (
            <> آخر تدوير: {new Date(cfg.data.last_rotated_at).toLocaleString("ar")}</>
          )}
        </div>
        <button
          onClick={() => rotate.mutate()}
          disabled={rotate.isPending}
          className="px-4 h-10 rounded-lg font-semibold text-sm bg-secondary text-secondary-foreground flex items-center gap-2"
        >
          <RefreshCcw className="w-4 h-4" />
          {hasKey ? "تدوير المفتاح" : "توليد مفتاح جديد"}
        </button>
        {freshKey && (
          <div className="mt-2 rounded-lg border-2 border-amber-400 bg-amber-50 p-3">
            <div className="text-xs font-bold text-amber-900 mb-1">
              انسخ المفتاح الآن — لن يُعرض مرة أخرى
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-xs bg-white border rounded p-2 break-all font-mono">
                {freshKey}
              </code>
              <button
                onClick={() => copy(freshKey, "تم نسخ المفتاح")}
                className="px-3 h-9 rounded-lg bg-primary text-primary-foreground text-xs flex items-center gap-1"
              >
                <Copy className="w-3 h-3" /> نسخ
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-xl border bg-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-primary" />
          <div className="font-bold">تعليمات الربط لخدمة Onyx</div>
        </div>
        <div className="text-sm space-y-2">
          <div>
            <div className="text-xs text-muted-foreground mb-1">Endpoint (POST)</div>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-xs bg-muted rounded p-2 break-all font-mono">{ingestUrl}</code>
              <button
                onClick={() => copy(ingestUrl)}
                className="px-3 h-9 rounded-lg bg-muted text-xs flex items-center gap-1"
              >
                <Copy className="w-3 h-3" /> نسخ
              </button>
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">Headers</div>
            <pre className="text-xs bg-muted rounded p-2 overflow-x-auto font-mono">{`Authorization: Bearer <ONYX_API_KEY>
Content-Type: application/json`}</pre>
          </div>
          <div>
            <div className="text-xs text-muted-foreground mb-1">مثال payload</div>
            <pre className="text-xs bg-muted rounded p-2 overflow-x-auto font-mono">{samplePayload}</pre>
            <div className="text-xs text-muted-foreground mt-1">
              القيم المسموحة لـ <code>dataset</code>: products, stock, sales, customers — حد أقصى 20,000 صف لكل طلب.
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border bg-card p-4 space-y-3">
        <div className="font-bold">صحة التكامل (قراءة فقط)</div>
        {health.isLoading ? (
          <div className="text-sm text-muted-foreground">جارٍ الفحص...</div>
        ) : health.data ? (
          <>
            <div className="flex items-center gap-2 text-sm">
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  health.data.state === "healthy"
                    ? "bg-emerald-100 text-emerald-700"
                    : health.data.state === "degraded"
                      ? "bg-amber-100 text-amber-700"
                      : "bg-muted text-muted-foreground"
                }`}
              >
                {ONYX_HEALTH_LABEL[health.data.state]}
              </span>
              <span className="text-xs text-muted-foreground">{health.data.reasons.join(" — ")}</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {health.data.datasets.map((d) => (
                <div key={d.dataset} className="rounded-lg border p-2 text-xs space-y-1">
                  <div className="font-bold">{d.dataset}</div>
                  <div className="text-muted-foreground">{FRESHNESS_LABEL[d.freshness]}</div>
                  <div className="text-muted-foreground">
                    {d.last_sync_at ? new Date(d.last_sync_at).toLocaleString("ar") : "—"}
                  </div>
                  <div className="text-muted-foreground">صفوف آخر دفعة: {d.rows_last_batch}</div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="text-sm text-muted-foreground">تعذّر جلب حالة التكامل.</div>
        )}
      </div>

      <div className="rounded-xl border bg-card p-4 space-y-2">
        <div className="font-bold">تقرير المطابقة مع أصناف البوابة (بدون أي تعديل)</div>
        {reconcile.isLoading ? (
          <div className="text-sm text-muted-foreground">جارٍ الحساب...</div>
        ) : reconcile.data ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
              {[
                ["أصناف Onyx", reconcile.data.onyx_skus],
                ["أصناف البوابة", reconcile.data.portal_skus],
                ["مطابق", reconcile.data.matched],
                ["مختلف", reconcile.data.different],
                ["غير موجود بالبوابة", reconcile.data.missing_in_portal],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-lg border p-2">
                  <div className="text-muted-foreground">{label}</div>
                  <div className="font-bold text-base">{Number(value)}</div>
                </div>
              ))}
            </div>
            {reconcile.data.rows.length > 0 && (
              <div className="overflow-x-auto max-h-72">
                <table className="w-full text-xs">
                  <thead className="bg-muted">
                    <tr>
                      <th className="p-2 text-right">رقم الصنف</th>
                      <th className="p-2 text-right">Onyx</th>
                      <th className="p-2 text-right">البوابة</th>
                      <th className="p-2 text-right">الفرق</th>
                      <th className="p-2 text-right">الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reconcile.data.rows.slice(0, 100).map((r) => (
                      <tr key={`${r.sku}-${r.status}`} className="border-t">
                        <td className="p-2 font-mono">{r.sku}</td>
                        <td className="p-2">{r.onyx_qty}</td>
                        <td className="p-2">{r.portal_qty ?? "—"}</td>
                        <td className="p-2">{r.diff ?? "—"}</td>
                        <td className="p-2">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : (
          <div className="text-sm text-muted-foreground">لا توجد لقطة مخزون بعد.</div>
        )}
      </div>

      <div className="rounded-xl border bg-card p-4">
        <div className="font-bold mb-2">آخر عمليات المزامنة</div>

        {logs.isLoading ? (
          <div className="text-sm text-muted-foreground">جارٍ التحميل...</div>
        ) : (logs.data ?? []).length === 0 ? (
          <div className="text-sm text-muted-foreground">لا توجد سجلات بعد.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted">
                <tr>
                  <th className="p-2 text-right">الوقت</th>
                  <th className="p-2 text-right">النوع</th>
                  <th className="p-2 text-right">الحالة</th>
                  <th className="p-2 text-right">مستلم</th>
                  <th className="p-2 text-right">مكتوب</th>
                  <th className="p-2 text-right">IP</th>
                  <th className="p-2 text-right">الخطأ</th>
                </tr>
              </thead>
              <tbody>
                {logs.data!.map((l) => (
                  <tr key={l.id} className="border-t">
                    <td className="p-2 whitespace-nowrap">{new Date(l.created_at).toLocaleString("ar")}</td>
                    <td className="p-2">{l.dataset}</td>
                    <td className="p-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          l.status === "success"
                            ? "bg-emerald-100 text-emerald-700"
                            : l.status === "rejected"
                              ? "bg-amber-100 text-amber-700"
                              : "bg-red-100 text-red-700"
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                    <td className="p-2">{l.rows_received}</td>
                    <td className="p-2">{l.rows_written}</td>
                    <td className="p-2 font-mono">{l.source_ip ?? "-"}</td>
                    <td className="p-2 text-red-600">{l.error_message ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
