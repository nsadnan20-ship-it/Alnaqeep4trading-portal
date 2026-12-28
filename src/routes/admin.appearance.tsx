import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Palette, Check, RotateCcw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  THEME_PRESETS,
  applyTheme,
  getPreset,
  useAppearanceSettings,
  type ThemeVars,
} from "@/lib/theme";

export const Route = createFileRoute("/admin/appearance")({
  head: () => ({
    meta: [
      { title: "إعدادات مظهر التطبيق — العامري" },
      { name: "description", content: "التحكم في ألوان وهوية تطبيق العامري من لوحة الإدارة." },
      { property: "og:title", content: "إعدادات مظهر التطبيق — العامري" },
      { property: "og:description", content: "اختر قالب الألوان أو خصص الهوية البصرية للتطبيق." },
    ],
  }),
  component: AppearancePage,
});

const CUSTOM_FIELDS: { key: keyof ThemeVars; label: string }[] = [
  { key: "primary", label: "اللون الرئيسي" },
  { key: "secondary", label: "اللون الثانوي" },
  { key: "accent", label: "لون التمييز" },
  { key: "background", label: "لون الخلفية" },
  { key: "card", label: "لون البطاقات" },
  { key: "gold", label: "اللون الذهبي" },
];

function AppearancePage() {
  const qc = useQueryClient();
  const { data } = useAppearanceSettings();
  const [preset, setPreset] = useState("current");
  const [custom, setCustom] = useState<ThemeVars>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data) return;
    setPreset(data.preset);
    setCustom(data.custom ?? {});
  }, [data]);

  // Live preview while editing
  useEffect(() => {
    applyTheme({ ...getPreset(preset).vars, ...custom });
  }, [preset, custom]);

  const save = async () => {
    setSaving(true);
    const payload = {
      theme_preset: preset,
      theme_custom: Object.keys(custom).length ? custom : null,
    };
    const { error } = await supabase.from("admin_settings").update(payload as any).eq("id", 1);
    setSaving(false);
    if (error) return toast.error("تعذر حفظ المظهر: " + error.message);
    qc.invalidateQueries({ queryKey: ["appearance-settings"] });
    toast.success("تم حفظ مظهر التطبيق");
  };

  const resetCustom = () => setCustom({});

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <Palette className="w-4.5 h-4.5" />
        </div>
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold leading-tight">إعدادات مظهر التطبيق</h1>
          <p className="text-xs text-muted-foreground">اختر قالب الألوان المعتمد أو خصص الهوية البصرية.</p>
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2">
        {THEME_PRESETS.map((p) => {
          const active = preset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={`text-right rounded-2xl border p-4 transition bg-card hover:bg-muted/40 ${
                active ? "border-primary ring-2 ring-ring shadow-soft" : "border-border"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm">{p.name}</span>
                {active && <Check className="w-4 h-4 text-primary shrink-0" />}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">{p.description}</p>
              <div className="flex gap-1.5 mt-3">
                {p.swatch.map((c) => (
                  <span key={c} className="w-7 h-7 rounded-lg border" style={{ background: c }} />
                ))}
              </div>
            </button>
          );
        })}
      </section>

      <section className="rounded-2xl border bg-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold text-sm">تخصيص متقدم (اختياري)</h2>
          <button
            type="button"
            onClick={resetCustom}
            className="text-xs font-bold text-primary flex items-center gap-1 hover:underline"
          >
            <RotateCcw className="w-3.5 h-3.5" /> إعادة الافتراضي
          </button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          هذه القيم تُطبَّق فوق القالب المختار. اتركها فارغة لاستخدام ألوان القالب.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          {CUSTOM_FIELDS.map((f) => {
            const value = (custom[f.key] as string) || (getPreset(preset).vars[f.key] as string) || "#ffffff";
            return (
              <label key={String(f.key)} className="flex items-center gap-2 rounded-xl border p-2">
                <input
                  type="color"
                  value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : "#ffffff"}
                  onChange={(e) => setCustom({ ...custom, [f.key]: e.target.value })}
                  className="w-9 h-9 rounded-lg border bg-transparent cursor-pointer shrink-0"
                />
                <span className="text-xs font-semibold min-w-0 truncate">{f.label}</span>
              </label>
            );
          })}
        </div>
      </section>

      <div className="flex gap-2">
        <button
          onClick={save}
          disabled={saving}
          className="h-11 px-6 rounded-xl bg-primary text-primary-foreground font-bold text-sm hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "جارٍ الحفظ..." : "حفظ المظهر"}
        </button>
        <button
          onClick={() => { setPreset(data?.preset ?? "current"); setCustom(data?.custom ?? {}); }}
          className="h-11 px-5 rounded-xl border font-bold text-sm hover:bg-muted"
        >
          إلغاء التغييرات
        </button>
      </div>
    </div>
  );
}
