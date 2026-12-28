/**
 * Quick Data Grid — شبكة بيانات سريعة قابلة للتحرير مع بحث واختصارات لوحة المفاتيح.
 * تُعاد استخدامها في أي شاشة إدارية تحتاج تحريرًا سريعًا (الأسعار، المخزون...).
 *
 * الاختصارات:
 *   /            → التركيز على حقل البحث
 *   ↑ / ↓        → التنقل بين الصفوف
 *   Enter        → حفظ الخلية الحالية والانتقال للصف التالي
 *   Esc          → إلغاء التعديل الحالي
 *   Ctrl/⌘ + S   → حفظ كل التعديلات المعلّقة
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search, Loader2, Save, RotateCcw, Check } from "lucide-react";

export interface GridColumn<T> {
  key: string;
  label: string;
  /** قيمة العرض */
  value: (row: T) => string | number;
  /** قابل للتحرير رقميًا */
  editable?: boolean;
  width?: string;
  align?: "start" | "end" | "center";
}

export interface QuickDataGridProps<T> {
  rows: readonly T[];
  columns: readonly GridColumn<T>[];
  rowId: (row: T) => string;
  /** نص البحث المطابق لكل صف */
  searchText: (row: T) => string;
  /** حفظ التعديلات المعلّقة: id → { colKey: value } */
  onSave: (changes: Record<string, Record<string, number>>) => Promise<void> | void;
  placeholder?: string;
  emptyLabel?: string;
  maxRows?: number;
  disabled?: boolean;
}

export function QuickDataGrid<T>({
  rows, columns, rowId, searchText, onSave,
  placeholder = "ابحث… (اضغط / للتركيز)",
  emptyLabel = "لا توجد بيانات",
  maxRows = 60,
  disabled = false,
}: QuickDataGridProps<T>) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [draft, setDraft] = useState<Record<string, Record<string, number>>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);

  const searchRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = term ? rows.filter((r) => searchText(r).toLowerCase().includes(term)) : rows;
    return list.slice(0, maxRows);
  }, [rows, q, searchText, maxRows]);

  useEffect(() => { setActive(0); }, [q]);

  const pendingCount = useMemo(
    () => Object.values(draft).reduce((s, cols) => s + Object.keys(cols).length, 0),
    [draft],
  );

  const save = useCallback(async () => {
    if (!pendingCount || saving) return;
    setSaving(true);
    try {
      const n = pendingCount;
      await onSave(draft);
      setDraft({});
      setSaved(`تم حفظ ${n} تعديل`);
      window.setTimeout(() => setSaved(null), 3000);
    } finally {
      setSaving(false);
    }
  }, [draft, pendingCount, onSave, saving]);


  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = containerRef.current;
      if (!el) return;
      const inside = el.contains(document.activeElement);
      if (e.key === "/" && !inside) {
        e.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (!inside) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save();
        return;
      }
      if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, filtered.length - 1)); }
      if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
      if (e.key === "Escape") { setDraft({}); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filtered.length, save]);

  const setCell = (id: string, key: string, raw: string) => {
    const num = Number(raw);
    setDraft((d) => {
      const next = { ...d, [id]: { ...(d[id] ?? {}) } };
      if (raw === "" || Number.isNaN(num)) delete next[id][key];
      else next[id][key] = num;
      if (!Object.keys(next[id]).length) delete next[id];
      return next;
    });
  };

  return (
    <div ref={containerRef} className="rounded-2xl border bg-card overflow-hidden">
      <div className="p-3 border-b flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={searchRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={placeholder}
            className="w-full h-9 rounded-lg border border-input bg-background pr-9 pl-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <button
          type="button"
          onClick={() => setDraft({})}
          disabled={!pendingCount || saving}
          className="h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
        >
          <RotateCcw className="w-3.5 h-3.5" /> تراجع
        </button>
        <button
          type="button"
          onClick={() => void save()}
          disabled={!pendingCount || saving || disabled}
          className="h-9 px-4 rounded-lg bg-primary text-primary-foreground text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          حفظ {pendingCount ? `(${pendingCount})` : ""}
        </button>
        {saved && (
          <span className="text-[11px] font-bold text-emerald-600 inline-flex items-center gap-1" role="status">
            <Check className="w-3.5 h-3.5" /> {saved}
          </span>
        )}
      </div>


      <div>
        <table className="w-full text-sm table-fixed">

          <thead className="bg-muted/40 text-xs">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={`px-2 py-2 font-bold ${c.align === "center" ? "text-center" : c.align === "end" ? "text-end" : "text-start"}`} style={{ width: c.width }}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {filtered.map((row, i) => {
              const id = rowId(row);
              return (
                <tr
                  key={id}
                  onMouseEnter={() => setActive(i)}
                  className={i === active ? "bg-primary/5" : undefined}
                >
                  {columns.map((c) => {
                    const pending = draft[id]?.[c.key];
                    if (!c.editable) {
                      return <td key={c.key} className="px-2 py-2 truncate" title={String(c.value(row) ?? "")}>{c.value(row)}</td>;
                    }
                    return (
                      <td key={c.key} className="px-1.5 py-1.5">
                        <input
                          type="number"
                          inputMode="decimal"
                          disabled={disabled}
                          defaultValue={String(c.value(row) ?? "")}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => setCell(id, c.key, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              setActive(Math.min(i + 1, filtered.length - 1));
                            }
                          }}
                          className={`w-full min-w-0 h-8 rounded-lg border bg-background px-1 text-[13px] text-center focus:outline-none focus:ring-2 focus:ring-ring ${
                            pending !== undefined ? "border-gold ring-1 ring-gold/40" : "border-input"
                          }`}
                        />
                      </td>

                    );
                  })}
                </tr>
              );
            })}
            {!filtered.length && (
              <tr><td colSpan={columns.length} className="px-3 py-10 text-center text-muted-foreground text-sm">{emptyLabel}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="px-3 py-2 border-t bg-muted/20 text-[11px] text-muted-foreground">
        اختصارات: <b>/</b> بحث · <b>↑↓</b> تنقل · <b>Enter</b> الصف التالي · <b>Ctrl/⌘+S</b> حفظ · <b>Esc</b> إلغاء
      </div>
    </div>
  );
}
