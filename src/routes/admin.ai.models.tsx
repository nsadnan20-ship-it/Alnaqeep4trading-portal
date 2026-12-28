/**
 * إدارة النماذج — المرحلة السابعة (بند 1).
 * النموذج الافتراضي والبديل وحدود الاستهلاك كإعداد نظام مركزي.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Cpu, Save } from "lucide-react";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { useSystemConfig } from "@/lib/config/system-config";
import { userMessage } from "@/lib/errors/app-error";

export const Route = createFileRoute("/admin/ai/models")({
  head: () => ({
    meta: [
      { title: "إدارة نماذج الذكاء | بوابة العامري" },
      { name: "description", content: "اختيار النموذج الافتراضي والبديل وضبط حدود الاستهلاك لمنصة الذكاء الاصطناعي." },
      { property: "og:title", content: "إدارة نماذج الذكاء" },
      { property: "og:description", content: "تحكم مركزي في النماذج ودرجة الإبداع وحدود الاستهلاك." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGuard permission="ai.models.manage">
      <Models />
    </PermissionGuard>
  ),
});

const MODELS = [
  { id: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash — متوازن (افتراضي)" },
  { id: "google/gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite — الأسرع والأوفر" },
  { id: "google/gemini-2.5-pro", label: "Gemini 2.5 Pro — الأعلى دقة" },
];

function Models() {
  const { config, save } = useSystemConfig();
  const [d, setD] = useState(config.ai);
  const [busy, setBusy] = useState(false);
  const [snap, setSnap] = useState(config.ai);
  if (snap !== config.ai) { setSnap(config.ai); setD(config.ai); }

  const persist = async () => {
    setBusy(true);
    try {
      await save({ ai: { defaultModel: d.defaultModel, fallbackModel: d.fallbackModel, temperature: d.temperature, maxTokens: d.maxTokens } });
      toast.success("تم حفظ إعدادات النماذج");
    } catch (e) { toast.error(userMessage(e)); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4 max-w-2xl" dir="rtl">
      <h1 className="text-lg font-extrabold flex items-center gap-2"><Cpu className="w-5 h-5 text-primary" /> إدارة النماذج</h1>
      <div className="rounded-2xl border bg-card p-4 space-y-3">
        <Field label="النموذج الافتراضي">
          <select value={d.defaultModel} onChange={(e) => setD({ ...d, defaultModel: e.target.value })} className="w-full h-10 rounded-lg border bg-background px-2 text-sm">
            {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </Field>
        <Field label="النموذج البديل عند التعذّر">
          <select value={d.fallbackModel} onChange={(e) => setD({ ...d, fallbackModel: e.target.value })} className="w-full h-10 rounded-lg border bg-background px-2 text-sm">
            {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </Field>
        <Field label={`درجة الإبداع (${d.temperature})`}>
          <input type="range" min={0} max={1} step={0.1} value={d.temperature}
            onChange={(e) => setD({ ...d, temperature: Number(e.target.value) })} className="w-full accent-[hsl(var(--primary))]" />
        </Field>
        <Field label="أقصى عدد وحدات في الرد">
          <input type="number" value={d.maxTokens} onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setD({ ...d, maxTokens: Number(e.target.value) })}
            className="w-full h-10 rounded-lg border bg-background px-2 text-sm text-left" />
        </Field>
        <button disabled={busy} onClick={() => void persist()} className="h-10 px-4 rounded-lg bg-primary text-primary-foreground font-bold text-sm flex items-center gap-1 disabled:opacity-60">
          <Save className="w-4 h-4" /> حفظ
        </button>
      </div>
      <p className="text-[12px] text-muted-foreground">
        النماذج تعمل عبر بوابة الذكاء المدمجة في المنصة — لا حاجة لمفاتيح خارجية.
      </p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-bold">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}
