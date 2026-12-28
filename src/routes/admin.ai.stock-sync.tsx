import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { buildCsvFromRecords, downloadCsv } from "@/lib/csv-safe";
import { supabase } from "@/integrations/supabase/client";
import { applyStockSync, previewStockSync, rollbackStockSync } from "@/lib/platform/stock-reconcile";
import {
  Loader2, PackageSearch, CheckCircle2, AlertTriangle, PlayCircle, RefreshCw,
  Download, Undo2, History, ShieldAlert,
} from "lucide-react";

export const Route = createFileRoute("/admin/ai/stock-sync")({
  component: StockSyncPage,
  head: () => ({
    meta: [
      { title: "مزامنة مخزون الأصناف (تجريبي) | بوابة العامري" },
      { name: "description", content: "تحديث تجريبي لكمية المخزون في بوابة العامري من بيانات الذكاء الاصطناعي فقط." },
    ],
  }),
});

const nfInt = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 });

type Preview = {
  ai_skus: number;
  matched: number;
  will_update: number;
  unchanged: number;
  unmatched: number;
  ambiguous: number;
  sample_unmatched: Array<{ sku: string; qty: number }>;
  sample_ambiguous: Array<{ sku: string; qty: number; products: number }>;
  sample_changes: Array<{ sku: string; name: string; old: number; new: number }>;
};

type ApplyResult = {
  snapshot_id: string;
  updated: number;
  unchanged: number;
  unmatched: number;
  ambiguous: number;
  matched: number;
  changes: Array<{ product_id: string; sku: string; name: string; old: number; new: number }>;
};

type Snapshot = {
  id: string;
  created_at: string;
  created_by: string | null;
  rolled_back_at: string | null;
  summary: ApplyResult;
  changes: ApplyResult["changes"];
};

// التصدير يمر عبر المعالج المركزي الوحيد (منع Formula Injection).
function toCsv(rows: Array<Record<string, unknown>>, headers: string[]): string {
  return buildCsvFromRecords(headers, rows);
}

function StockSyncPage() {
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<ApplyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);

  const loadSnapshots = async () => {
    const { data } = await supabase
      .from("stock_sync_snapshots")
      .select("id, created_at, created_by, rolled_back_at, summary, changes")
      .order("created_at", { ascending: false })
      .limit(20);
    setSnapshots((data as any) ?? []);
  };
  useEffect(() => { loadSnapshots(); }, []);

  const runPreview = async () => {
    setLoading(true); setError(null); setResult(null);
    try {
      setPreview((await previewStockSync()) as any);
    } catch (e: any) {
      setError(e?.message ?? "فشل تحميل المعاينة");
    } finally { setLoading(false); }
  };

  const runApply = async () => {
    if (!confirm) return;
    setApplying(true); setError(null);
    try {
      const r = (await applyStockSync()) as any;
      setResult(r);
      await Promise.all([runPreview(), loadSnapshots()]);
    } catch (e: any) {
      setError(e?.message ?? "فشل تنفيذ المزامنة");
    } finally { setApplying(false); setConfirm(false); }
  };

  const runRollback = async (snapId: string) => {
    if (!window.confirm("سيتم استرجاع قيم المخزون السابقة لهذه العملية. هل تريد المتابعة؟")) return;
    setRollingBackId(snapId); setError(null);
    try {
      await rollbackStockSync(snapId);
      await loadSnapshots();
    } catch (e: any) {
      setError(e?.message ?? "فشل الاسترجاع");
    } finally { setRollingBackId(null); }
  };

  const downloadPreviewReport = () => {
    if (!preview) return;
    const rows = [
      ...preview.sample_changes.map((r) => ({ نوع: "سيتم تحديثه", SKU: r.sku, الاسم: r.name, الحالي: r.old, الجديد: r.new, "عدد المطابقات": 1 })),
      ...preview.sample_unmatched.map((r) => ({ نوع: "غير مطابق", SKU: r.sku, الاسم: "", الحالي: "", الجديد: r.qty, "عدد المطابقات": 0 })),
      ...preview.sample_ambiguous.map((r) => ({ نوع: "غير فريد (مُتخطى)", SKU: r.sku, الاسم: "", الحالي: "", الجديد: r.qty, "عدد المطابقات": r.products })),
    ];
    downloadCsv(`stock-sync-preview-${Date.now()}.csv`,
      toCsv(rows, ["نوع", "رقم الصنف", "الاسم", "الحالي", "الجديد", "عدد المطابقات"]));
  };

  const downloadResultReport = () => {
    if (!result) return;
    const rows = result.changes.map((c) => ({ SKU: c.sku, الاسم: c.name, "قبل": c.old, "بعد": c.new }));
    downloadCsv(`stock-sync-applied-${result.snapshot_id}.csv`,
      toCsv(rows, ["رقم الصنف", "الاسم", "قبل", "بعد"]));
  };

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="rounded-2xl p-4 bg-gradient-to-l from-amber-50 via-yellow-50 to-orange-50 border">
        <div className="flex items-center gap-2 text-amber-900 font-bold">
          <PackageSearch className="w-5 h-5" />
          مزامنة مخزون الأصناف (تجريبي)
        </div>
        <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
          يُحدَّث <b>كمية المخزون فقط</b> للأصناف الموجودة في بوابة العامري بمطابقة <b>رقم الصنف</b> أو <b>Barcode</b> مع
          <code className="mx-1 text-xs">ai_stock_snapshot</code>. لا يتم إنشاء/حذف أصناف ولا تعديل أي حقل آخر.
          الميزة تعمل بوضع <b>Dry Run</b> افتراضياً: يجب مراجعة المعاينة أولاً ثم تأكيد التنفيذ.
          الأصناف <b>غير الفريدة</b> (أكثر من منتج بنفس SKU/Barcode) تُتخطى تلقائياً وتُدرج ضمن التقرير.
        </p>
      </div>

      <div className="flex gap-2 flex-wrap">
        <button onClick={runPreview} disabled={loading}
          className="h-10 px-4 rounded-lg bg-white border font-bold text-sm flex items-center gap-2 hover:bg-muted disabled:opacity-50">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          حساب المعاينة (Dry Run)
        </button>
        {preview && (
          <button onClick={downloadPreviewReport}
            className="h-10 px-4 rounded-lg bg-white border font-bold text-sm flex items-center gap-2 hover:bg-muted">
            <Download className="w-4 h-4" /> تنزيل تقرير المعاينة CSV
          </button>
        )}
        {preview && preview.will_update > 0 && !confirm && (
          <button onClick={() => setConfirm(true)}
            className="h-10 px-4 rounded-lg bg-primary text-primary-foreground font-bold text-sm flex items-center gap-2">
            <PlayCircle className="w-4 h-4" /> بدء المزامنة ({nfInt.format(preview.will_update)} صنف)
          </button>
        )}
        {confirm && (
          <>
            <button onClick={runApply} disabled={applying}
              className="h-10 px-4 rounded-lg bg-emerald-600 text-white font-bold text-sm flex items-center gap-2 disabled:opacity-50">
              {applying ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              تأكيد التنفيذ الآن
            </button>
            <button onClick={() => setConfirm(false)} disabled={applying}
              className="h-10 px-4 rounded-lg border text-sm">إلغاء</button>
          </>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> {error}
        </div>
      )}

      {preview && (
        <div className="rounded-xl border bg-white p-4 space-y-3">
          <div className="font-bold text-sm">نتيجة المعاينة</div>
          <div className="grid grid-cols-2 md:grid-cols-6 gap-2 text-xs">
            <Stat label="أصناف في المصدر" value={preview.ai_skus} tone="slate" />
            <Stat label="مطابقة فريدة" value={preview.matched} tone="indigo" />
            <Stat label="سيتم تحديثها" value={preview.will_update} tone="emerald" />
            <Stat label="بدون تغيير" value={preview.unchanged} tone="slate" />
            <Stat label="غير مطابقة" value={preview.unmatched} tone="amber" />
            <Stat label="غير فريدة (مُتخطاة)" value={preview.ambiguous} tone="red" />
          </div>

          {preview.ambiguous > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 mt-0.5" />
              <div>
                يوجد {nfInt.format(preview.ambiguous)} SKU مرتبط بأكثر من منتج في بوابة العامري.
                لن تتم أي كتابة لهذه الأصناف حماية من التحديث الخاطئ. راجع القائمة أدناه ووحّد SKU/Barcode يدوياً.
              </div>
            </div>
          )}

          <SampleTable title={`عيّنة من التغييرات (${preview.sample_changes.length})`}
            headers={["رقم الصنف", "الاسم", "المخزون الحالي", "المخزون الجديد"]}
            rows={preview.sample_changes.map((r) => [r.sku, r.name, nfInt.format(r.old), nfInt.format(r.new)])} />

          {preview.sample_ambiguous?.length > 0 && (
            <SampleTable title={`الأصناف غير الفريدة (${preview.sample_ambiguous.length})`}
              headers={["رقم الصنف", "الكمية", "عدد المنتجات المتطابقة"]}
              rows={preview.sample_ambiguous.map((r) => [r.sku, nfInt.format(r.qty), nfInt.format(r.products)])} />
          )}

          {preview.sample_unmatched?.length > 0 && (
            <SampleTable title={`الأصناف غير المطابقة (${preview.sample_unmatched.length})`}
              headers={["رقم الصنف", "الكمية"]}
              rows={preview.sample_unmatched.map((r) => [r.sku, nfInt.format(r.qty)])} />
          )}
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
          <div className="font-bold text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5" /> اكتملت المزامنة بنجاح
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
            <Stat label="تم تحديثها" value={result.updated} tone="emerald" />
            <Stat label="مطابقة" value={result.matched} tone="indigo" />
            <Stat label="بدون تغيير" value={result.unchanged} tone="slate" />
            <Stat label="غير مطابقة" value={result.unmatched} tone="amber" />
            <Stat label="غير فريدة (مُتخطاة)" value={result.ambiguous} tone="red" />
          </div>
          <div className="flex gap-2 flex-wrap">
            <button onClick={downloadResultReport}
              className="h-9 px-3 rounded-lg bg-white border text-xs font-bold flex items-center gap-1">
              <Download className="w-4 h-4" /> تنزيل تقرير التنفيذ CSV
            </button>
          </div>
          <p className="text-[11px] text-emerald-800">
            رقم اللقطة: <code dir="ltr">{result.snapshot_id}</code> — يمكنك الاسترجاع من قسم "السجل" أدناه.
          </p>
        </div>
      )}

      <div className="rounded-xl border bg-white p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="font-bold text-sm flex items-center gap-2">
            <History className="w-4 h-4" /> سجل عمليات المزامنة (آخر 20)
          </div>
          <button onClick={loadSnapshots} className="text-xs px-2 h-8 rounded-md border">تحديث</button>
        </div>
        {snapshots.length === 0 ? (
          <div className="text-xs text-muted-foreground py-4 text-center">لا توجد عمليات مسجّلة بعد.</div>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-muted/50">
              <tr>
                <th className="p-2 text-right">التاريخ</th>
                <th className="p-2 text-right">مُحدَّث</th>
                <th className="p-2 text-right">غير مطابق</th>
                <th className="p-2 text-right">غير فريد</th>
                <th className="p-2 text-right">الحالة</th>
                <th className="p-2 text-right">إجراء</th>
              </tr>
            </thead>
            <tbody>
              {snapshots.map((s) => (
                <tr key={s.id} className="border-t">
                  <td className="p-2 tabular-nums">{new Date(s.created_at).toLocaleString("ar-EG")}</td>
                  <td className="p-2 tabular-nums">{nfInt.format(s.summary?.updated ?? 0)}</td>
                  <td className="p-2 tabular-nums">{nfInt.format(s.summary?.unmatched ?? 0)}</td>
                  <td className="p-2 tabular-nums">{nfInt.format(s.summary?.ambiguous ?? 0)}</td>
                  <td className="p-2">
                    {s.rolled_back_at
                      ? <span className="text-slate-500">مُسترجعة</span>
                      : <span className="text-emerald-700 font-bold">نشطة</span>}
                  </td>
                  <td className="p-2 flex gap-1">
                    <button
                      onClick={() => downloadCsv(`stock-sync-${s.id}.csv`,
                        toCsv((s.changes ?? []).map((c) => ({ SKU: c.sku, الاسم: c.name, "قبل": c.old, "بعد": c.new })),
                          ["رقم الصنف", "الاسم", "قبل", "بعد"]))}
                      className="h-7 px-2 rounded border text-[11px] flex items-center gap-1">
                      <Download className="w-3 h-3" /> CSV
                    </button>
                    {!s.rolled_back_at && (s.summary?.updated ?? 0) > 0 && (
                      <button onClick={() => runRollback(s.id)} disabled={rollingBackId === s.id}
                        className="h-7 px-2 rounded bg-red-600 text-white text-[11px] flex items-center gap-1 disabled:opacity-50">
                        {rollingBackId === s.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Undo2 className="w-3 h-3" />}
                        استرجاع
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function SampleTable({ title, headers, rows }: { title: string; headers: string[]; rows: (string | number)[][] }) {
  if (!rows.length) return null;
  return (
    <details className="border rounded-lg">
      <summary className="p-2 text-sm font-semibold cursor-pointer bg-muted/30">{title}</summary>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted/50">
            <tr>{headers.map((h) => <th key={h} className="p-2 text-right">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t">
                {r.map((c, j) => <td key={j} className="p-2 tabular-nums" dir={j === 0 ? "ltr" : undefined}>{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: "slate" | "indigo" | "emerald" | "amber" | "red" }) {
  const cls = {
    slate: "bg-slate-50 text-slate-800 border-slate-200",
    indigo: "bg-indigo-50 text-indigo-800 border-indigo-200",
    emerald: "bg-emerald-50 text-emerald-800 border-emerald-200",
    amber: "bg-amber-50 text-amber-900 border-amber-200",
    red: "bg-red-50 text-red-800 border-red-200",
  }[tone];
  return (
    <div className={`border rounded-lg p-2 ${cls}`}>
      <div className="text-[11px] opacity-80">{label}</div>
      <div className="font-extrabold text-base tabular-nums">{nfInt.format(value)}</div>
    </div>
  );
}
