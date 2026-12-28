/**
 * شاشة مراجعة الربط (Mapping Review) — بند 4
 * -------------------------------------------
 * تعرض لكل عمود في الملف: الاسم الأصلي، الحقل الرسمي المقترح، درجة الثقة،
 * وتسمح بتغيير الربط يدويًا أو تجاهل العمود. كل ربط يدوي يُحفظ في ذاكرة التعلّم
 * فيُطبَّق تلقائيًا في المرات القادمة.
 */
import { useMemo } from "react";
import { CheckCircle2, AlertTriangle, MinusCircle, Sparkles } from "lucide-react";
import type { MappingPlan } from "@/lib/platform/import.service";
import { officialLabel } from "@/lib/platform/fields";

const SOURCE_LABEL: Record<string, string> = {
  learned: "ربط متعلَّم",
  exact: "تطابق تام",
  alias: "مرادف معتمد",
  contains: "تطابق جزئي",
  fuzzy: "تطابق تقريبي",
};

export function MappingReview({
  plan,
  value,
  onChange,
  sampleRow,
}: {
  plan: MappingPlan;
  /** الخريطة الحالية: عنوان العمود → الحقل الرسمي */
  value: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  sampleRow?: Record<string, unknown>;
}) {
  const usedFields = useMemo(() => new Set(Object.values(value)), [value]);
  const missing = plan.fields.filter((f) => f.required && !usedFields.has(f.field));

  const setField = (header: string, field: string) => {
    const next = { ...value };
    if (!field) delete next[header];
    else {
      for (const [h, f] of Object.entries(next)) if (f === field && h !== header) delete next[h];
      next[header] = field;
    }
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
          <CheckCircle2 className="w-3.5 h-3.5" /> مرتبط: {Object.keys(value).length}
        </span>
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          <MinusCircle className="w-3.5 h-3.5" /> متجاهَل: {plan.matches.length - Object.keys(value).length}
        </span>
        {missing.length > 0 && (
          <span className="inline-flex items-center gap-1 text-destructive font-bold">
            <AlertTriangle className="w-3.5 h-3.5" /> حقول إلزامية ناقصة: {missing.map((m) => m.label).join("، ")}
          </span>
        )}
      </div>

      <div className="border rounded-xl overflow-hidden">
        <table className="w-full text-xs">
          <thead className="bg-muted">
            <tr>
              <th className="p-2 text-right">العمود في الملف</th>
              <th className="p-2 text-right">عيّنة</th>
              <th className="p-2 text-right">الحقل الرسمي في النظام</th>
              <th className="p-2 text-right">الثقة</th>
            </tr>
          </thead>
          <tbody>
            {plan.matches.map((m) => {
              const current = value[m.header] ?? "";
              const pct = Math.round((m.score || 0) * 100);
              return (
                <tr key={m.header} className="border-t align-middle">
                  <td className="p-2 font-semibold">{m.header}</td>
                  <td className="p-2 text-muted-foreground truncate max-w-[140px]">
                    {String(sampleRow?.[m.header] ?? "") || "—"}
                  </td>
                  <td className="p-2">
                    <select
                      value={current}
                      onChange={(e) => setField(m.header, e.target.value)}
                      className="h-9 w-full rounded-lg border bg-background px-2 text-xs"
                    >
                      <option value="">— تجاهل هذا العمود —</option>
                      {plan.fields.map((f) => (
                        <option key={f.field} value={f.field}>
                          {f.label}
                          {f.required ? " *" : ""}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="p-2 whitespace-nowrap">
                    {current ? (
                      <span
                        className={
                          "inline-flex items-center gap-1 font-bold " +
                          (pct >= 90 ? "text-emerald-700" : pct >= 75 ? "text-amber-600" : "text-muted-foreground")
                        }
                      >
                        <Sparkles className="w-3 h-3" />
                        {pct}% · {m.source ? SOURCE_LABEL[m.source] : "يدوي"}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="text-[11px] text-muted-foreground">
        يعتمد النظام أسماء الحقول الرسمية فقط ({plan.fields.slice(0, 4).map((f) => officialLabel(f.field)).join("، ")}…)
        بغض النظر عن مسميات الأعمدة في ملف المصدر. أي تعديل يدوي هنا يُحفظ ويُطبَّق تلقائيًا في الاستيرادات القادمة.
      </p>
    </div>
  );
}
