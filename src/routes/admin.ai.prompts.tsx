/**
 * مكتبة الأوامر — المرحلة السابعة (بند 1).
 * الأوامر إعداد نظام مخزّن في `system_config.ai.prompts` وليست ثوابت في الكود.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { BookOpen, Plus, Trash2, Save } from "lucide-react";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { useSystemConfig, type AiPromptDef } from "@/lib/config/system-config";
import { userMessage } from "@/lib/errors/app-error";

export const Route = createFileRoute("/admin/ai/prompts")({
  head: () => ({
    meta: [
      { title: "مكتبة الأوامر الذكية | بوابة العامري" },
      { name: "description", content: "إدارة مكتبة الأوامر الجاهزة للمساعد والتقارير الذكية في بوابة العامري." },
      { property: "og:title", content: "مكتبة الأوامر الذكية" },
      { property: "og:description", content: "أوامر جاهزة قابلة للتعديل تُغذّي المساعد والتحليل التنفيذي." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGuard permission="ai.prompts.manage">
      <Prompts />
    </PermissionGuard>
  ),
});

const SCOPES: Array<{ id: AiPromptDef["scope"]; label: string }> = [
  { id: "assistant", label: "المساعد الذكي" },
  { id: "executive", label: "التحليل التنفيذي" },
  { id: "reports", label: "التقارير الذكية" },
];

function Prompts() {
  const { config, save } = useSystemConfig();
  const [draft, setDraft] = useState<AiPromptDef[]>(config.ai.prompts);
  const [busy, setBusy] = useState(false);
  const [loadedFor, setLoadedFor] = useState(config.ai.prompts);
  if (loadedFor !== config.ai.prompts) { setLoadedFor(config.ai.prompts); setDraft(config.ai.prompts); }

  const patch = (i: number, p: Partial<AiPromptDef>) =>
    setDraft((d) => d.map((x, j) => (j === i ? { ...x, ...p } : x)));

  const add = () =>
    setDraft((d) => [...d, { id: `prompt-${Date.now()}`, title: "أمر جديد", scope: "assistant", prompt: "", enabled: true }]);

  const persist = async () => {
    setBusy(true);
    try {
      await save({ ai: { prompts: draft } });
      toast.success("تم حفظ مكتبة الأوامر");
    } catch (e) { toast.error(userMessage(e)); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4" dir="rtl">
      <header className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h1 className="text-lg font-extrabold flex items-center gap-2"><BookOpen className="w-5 h-5 text-primary" /> مكتبة الأوامر</h1>
          <p className="text-sm text-muted-foreground">أوامر جاهزة تظهر للمستخدم داخل وحدات الذكاء الاصطناعي.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={add} className="h-10 px-3 rounded-lg border font-bold text-sm flex items-center gap-1"><Plus className="w-4 h-4" /> إضافة</button>
          <button disabled={busy} onClick={() => void persist()} className="h-10 px-4 rounded-lg bg-primary text-primary-foreground font-bold text-sm flex items-center gap-1 disabled:opacity-60">
            <Save className="w-4 h-4" /> حفظ
          </button>
        </div>
      </header>

      <div className="grid md:grid-cols-2 gap-3">
        {draft.map((p, i) => (
          <div key={p.id} className="rounded-2xl border bg-card p-4 space-y-2">
            <div className="flex items-center gap-2">
              <input value={p.title} onChange={(e) => patch(i, { title: e.target.value })}
                className="flex-1 h-9 rounded-lg border bg-background px-2 text-sm font-bold" />
              <button onClick={() => setDraft((d) => d.filter((_, j) => j !== i))}
                className="h-9 w-9 rounded-lg border text-destructive flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
            </div>
            <div className="flex items-center gap-2">
              <select value={p.scope} onChange={(e) => patch(i, { scope: e.target.value as AiPromptDef["scope"] })}
                className="h-9 rounded-lg border bg-background px-2 text-sm">
                {SCOPES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
              <label className="flex items-center gap-1.5 text-sm">
                <input type="checkbox" checked={p.enabled} onChange={(e) => patch(i, { enabled: e.target.checked })} className="w-4 h-4" /> مفعّل
              </label>
            </div>
            <textarea value={p.prompt} onChange={(e) => patch(i, { prompt: e.target.value })} rows={3}
              className="w-full rounded-lg border bg-background p-2 text-sm" placeholder="نص الأمر..." />
          </div>
        ))}
      </div>
    </div>
  );
}
