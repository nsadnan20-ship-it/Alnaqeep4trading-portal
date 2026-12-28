/**
 * إعدادات منصة الذكاء الاصطناعي — المرحلة السابعة (بند 1 و 16).
 * كل السلوكيات إعداد نظام قابل للتعديل، لا ثوابت في الكود.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Settings, Save, ShieldCheck } from "lucide-react";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { useSystemConfig } from "@/lib/config/system-config";
import { userMessage } from "@/lib/errors/app-error";

export const Route = createFileRoute("/admin/ai/settings")({
  head: () => ({
    meta: [
      { title: "إعدادات الذكاء الاصطناعي | بوابة العامري" },
      { name: "description", content: "ضبط سلوك منصة الذكاء الاصطناعي: التوصيات، التنبؤ، التدقيق، ووضع القراءة فقط." },
      { property: "og:title", content: "إعدادات الذكاء الاصطناعي" },
      { property: "og:description", content: "تحكم مركزي في وحدات الذكاء الاصطناعي وسياسات الأمان." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGuard permission="ai.settings.manage">
      <AiSettings />
    </PermissionGuard>
  ),
});

function AiSettings() {
  const { config, save } = useSystemConfig();
  const [d, setD] = useState(config.ai);
  const [snap, setSnap] = useState(config.ai);
  const [busy, setBusy] = useState(false);
  if (snap !== config.ai) { setSnap(config.ai); setD(config.ai); }

  const persist = async () => {
    setBusy(true);
    try {
      await save({
        ai: {
          enabled: d.enabled, assistantReadOnly: d.assistantReadOnly,
          recommendationsEnabled: d.recommendationsEnabled, predictionsEnabled: d.predictionsEnabled,
          targetCoverDays: d.targetCoverDays, forecastHorizonDays: d.forecastHorizonDays,
          auditEnabled: d.auditEnabled,
        },
      });
      toast.success("تم حفظ إعدادات الذكاء الاصطناعي");
    } catch (e) { toast.error(userMessage(e)); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4 max-w-2xl" dir="rtl">
      <h1 className="text-lg font-extrabold flex items-center gap-2"><Settings className="w-5 h-5 text-primary" /> إعدادات الذكاء الاصطناعي</h1>

      <div className="rounded-2xl border bg-card p-4 space-y-2.5 text-sm">
        <Toggle label="تفعيل منصة الذكاء الاصطناعي" v={d.enabled} on={(v) => setD({ ...d, enabled: v })} />
        <Toggle label="المساعد للقراءة فقط (لا يعدّل أي بيانات)" v={d.assistantReadOnly} on={(v) => setD({ ...d, assistantReadOnly: v })} />
        <Toggle label="تفعيل محرك التوصيات" v={d.recommendationsEnabled} on={(v) => setD({ ...d, recommendationsEnabled: v })} />
        <Toggle label="تفعيل محرك التنبؤ بالطلب" v={d.predictionsEnabled} on={(v) => setD({ ...d, predictionsEnabled: v })} />
        <Toggle label="تسجيل كل عمليات الذكاء في سجل التدقيق" v={d.auditEnabled} on={(v) => setD({ ...d, auditEnabled: v })} />
        <Num label="أيام التغطية المستهدفة" v={d.targetCoverDays} on={(v) => setD({ ...d, targetCoverDays: v })} />
        <Num label="أفق التنبؤ (يوم)" v={d.forecastHorizonDays} on={(v) => setD({ ...d, forecastHorizonDays: v })} />
        <button disabled={busy} onClick={() => void persist()} className="h-10 px-4 rounded-lg bg-primary text-primary-foreground font-bold flex items-center gap-1 disabled:opacity-60">
          <Save className="w-4 h-4" /> حفظ
        </button>
      </div>

      <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 text-[13px] flex gap-2">
        <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <p>
          وضع القراءة فقط يمنع أي أمر كتابة قادم من المساعد، ويُطبَّق أيضًا على الخادم — تعطيله لا يمنح المساعد
          صلاحيات إضافية خارج صلاحيات المستخدم الحالي.
        </p>
      </div>
    </div>
  );
}

function Toggle({ label, v, on }: { label: string; v: boolean; on: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer">
      <input type="checkbox" checked={v} onChange={(e) => on(e.target.checked)} className="w-4 h-4" />
      <span className="flex-1">{label}</span>
    </label>
  );
}

function Num({ label, v, on }: { label: string; v: number; on: (v: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex-1">{label}</span>
      <input type="number" value={v} onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => on(Number(e.target.value))}
        className="w-28 h-9 rounded-lg border bg-background px-2 text-left" />
    </div>
  );
}
