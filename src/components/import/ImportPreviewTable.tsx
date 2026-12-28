/**
 * شاشة المعاينة والاعتماد — مرتبطة بمحرك الاستيراد الحقيقي.
 * تعرض كل صف سيُكتب فعلًا: جديد أم تحديث، القيم القديمة والجديدة،
 * التحذيرات، والصفوف المرفوضة مع سببها.
 */
import { useMemo, useState } from "react";
import { AlertTriangle, PlusCircle, RefreshCw, Minus } from "lucide-react";
import type { ImportPreview } from "@/lib/platform/preview";
import { formatInt } from "@/lib/format";

type Filter = "all" | "insert" | "update" | "unchanged" | "rejected";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "الكل" },
  { id: "insert", label: "سجلات جديدة" },
  { id: "update", label: "سيتم تحديثها" },
  { id: "unchanged", label: "بدون تغيير" },
  { id: "rejected", label: "مرفوضة" },
];

const PAGE = 100;

export function ImportPreviewTable({ preview }: { preview: ImportPreview }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(PAGE);
  const [q, setQ] = useState("");

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return preview.rows.filter((r) => {
      if (filter !== "all" && filter !== "rejected" && r.action !== filter) return false;
      if (filter === "rejected") return false;
      if (!s) return true;
      return JSON.stringify(r.values).toLowerCase().includes(s);
    });
  }, [preview.rows, filter, q]);

  const cols = preview.fields;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Stat label="سجلات جديدة" value={formatInt(preview.inserts)} tone="ok" />
        <Stat label="سيتم تحديثها" value={formatInt(preview.updates)} tone="warn" />
        <Stat label="بدون تغيير" value={formatInt(preview.unchanged)} tone="mute" />
        <Stat label="مرفوضة" value={formatInt(preview.rejected.length)} tone={preview.rejected.length ? "bad" : "mute"} />
      </div>

      {preview.notes.map((n) => (
        <p key={n} className="text-[12px] text-amber-700 flex items-center gap-1">
          <AlertTriangle className="w-3.5 h-3.5" /> {n}
        </p>
      ))}

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => { setFilter(f.id); setLimit(PAGE); }}
            className={`h-8 px-3 rounded-full text-xs font-bold border ${
              filter === f.id ? "bg-primary text-primary-foreground border-primary" : "bg-background"
            }`}
          >
            {f.label}
          </button>
        ))}
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }}
          placeholder="بحث في البيانات…"
          className="h-8 flex-1 min-w-[140px] rounded-lg border bg-background px-2 text-xs"
        />
      </div>

      {filter === "rejected" ? (
        <div className="max-h-[28rem] overflow-auto rounded-lg border divide-y">
          {preview.rejected.length === 0 && (
            <div className="p-6 text-center text-xs text-muted-foreground">لا توجد صفوف مرفوضة.</div>
          )}
          {preview.rejected.slice(0, limit).map((r) => (
            <div key={r.row} className="p-2 text-[12px]">
              <b>صف {r.row + 1}</b> — <span className="text-destructive">{r.reason}</span>
              <div className="text-muted-foreground truncate">{JSON.stringify(r.raw)}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-auto max-h-[28rem] rounded-lg border">
          <table className="w-full text-[12px]">
            <thead className="bg-muted sticky top-0 z-10">
              <tr>
                <th className="p-2 text-right font-bold">#</th>
                <th className="p-2 text-right font-bold">الحالة</th>
                {cols.map((c) => (
                  <th key={c.field} className="p-2 text-right font-bold whitespace-nowrap">{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map((r) => {
                const changed = new Map(r.changes.map((c) => [c.field, c]));
                return (
                  <tr key={r.index} className="border-t align-top">
                    <td className="p-2 text-muted-foreground">{r.index + 1}</td>
                    <td className="p-2 whitespace-nowrap">
                      {r.action === "insert" && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                          <PlusCircle className="w-3.5 h-3.5" /> جديد
                        </span>
                      )}
                      {r.action === "update" && (
                        <span className="inline-flex items-center gap-1 text-amber-600 font-bold">
                          <RefreshCw className="w-3.5 h-3.5" /> تحديث ({r.changes.length})
                        </span>
                      )}
                      {r.action === "unchanged" && (
                        <span className="inline-flex items-center gap-1 text-muted-foreground">
                          <Minus className="w-3.5 h-3.5" /> بدون تغيير
                        </span>
                      )}
                      {r.warnings.map((w) => (
                        <div key={w} className="text-[11px] text-destructive">{w}</div>
                      ))}
                    </td>
                    {cols.map((c) => {
                      const ch = changed.get(c.field);
                      const v = r.values[c.field];
                      return (
                        <td key={c.field} className="p-2 whitespace-nowrap">
                          {ch && r.action === "update" ? (
                            <span className="inline-flex items-center gap-1">
                              <span className="line-through text-muted-foreground">
                                {ch.oldValue == null || ch.oldValue === "" ? "—" : String(ch.oldValue)}
                              </span>
                              <span className="text-muted-foreground">←</span>
                              <b className="text-emerald-700">{String(ch.newValue ?? "")}</b>
                            </span>
                          ) : (
                            <span className={v == null || v === "" ? "text-muted-foreground" : ""}>
                              {v == null || v === "" ? "—" : String(v)}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {(filter === "rejected" ? preview.rejected.length : rows.length) > limit && (
        <button
          onClick={() => setLimit((l) => l + PAGE * 5)}
          className="h-9 w-full rounded-lg border text-xs font-bold hover:bg-muted"
        >
          عرض المزيد ({formatInt((filter === "rejected" ? preview.rejected.length : rows.length) - limit)} متبقٍ)
        </button>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: "ok" | "warn" | "bad" | "mute" }) {
  const cls =
    tone === "ok" ? "text-emerald-700 border-emerald-200 bg-emerald-50"
    : tone === "warn" ? "text-amber-700 border-amber-200 bg-amber-50"
    : tone === "bad" ? "text-destructive border-destructive/30 bg-destructive/10"
    : "text-muted-foreground bg-muted/40";
  return (
    <div className={`rounded-xl border p-2 text-center ${cls}`}>
      <div className="text-lg font-extrabold">{value}</div>
      <div className="text-[11px]">{label}</div>
    </div>
  );
}
