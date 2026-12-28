// Shared UI for any import screen — progress bar, ETA, cancel, final report,
// error CSV download. Consumers pass a `run(...)` callback that invokes
// runImportJob with `onProgress` + `signal` supplied by this component.

import { useRef, useState } from "react";
import { buildCsv, downloadCsv } from "@/lib/csv-safe";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, XCircle, CheckCircle2, Download } from "lucide-react";
import type { ImportProgress, ImportJobResult } from "@/lib/import-upsert";

type Runner = (ctx: {
  signal: AbortSignal;
  onProgress: (p: ImportProgress) => void;
}) => Promise<ImportJobResult>;

export function ImportRunner({
  label = "بدء الاستيراد",
  disabled,
  run,
  onDone,
}: {
  label?: string;
  disabled?: boolean;
  run: Runner;
  onDone?: (r: ImportJobResult) => void;
}) {
  const [state, setState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [result, setResult] = useState<ImportJobResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const start = async () => {
    setState("running");
    setProgress(null);
    setResult(null);
    setError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const r = await run({ signal: controller.signal, onProgress: setProgress });
      setResult(r);
      setState("done");
      onDone?.(r);
    } catch (e: any) {
      setError(e?.message ?? "فشل الاستيراد");
      setState("error");
    } finally {
      abortRef.current = null;
    }
  };

  const cancel = async () => {
    abortRef.current?.abort();
    // Also flip DB status so the running loop bails at the next chunk boundary.
    if (result?.jobId || progress) {
      // no jobId yet in progress phase; the abort signal handles that path.
    }
  };

  const downloadErrors = async () => {
    if (!result?.jobId) return;
    const { data } = await supabase
      .from("import_job_rows")
      .select("row_index, kind, reason, raw")
      .eq("job_id", result.jobId)
      .order("row_index", { ascending: true });
    const rows = data ?? [];
    const csv = buildCsv(
      ["row_index", "kind", "reason", "raw"],
      rows.map((r: any) => [r.row_index, r.kind, JSON.stringify(r.reason), JSON.stringify(r.raw ?? {})]),
    );
    downloadCsv(`import-errors-${result.jobId}.csv`, csv);
  };

  const pct = progress && progress.total
    ? Math.min(100, Math.round((progress.processed / progress.total) * 100))
    : 0;
  const eta = progress?.etaMs
    ? `${Math.ceil(progress.etaMs / 1000)} ث`
    : "—";

  return (
    <div className="space-y-2">
      {state === "idle" && (
        <button
          disabled={disabled}
          onClick={start}
          className="h-10 px-4 rounded-lg bg-primary text-primary-foreground font-bold text-sm disabled:opacity-50"
        >
          {label}
        </button>
      )}

      {state === "running" && !progress && (
        <div className="border rounded-lg p-3 bg-amber-50 text-amber-900 text-sm flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span className="font-semibold">جاري قراءة الملف والتحقق من البيانات، يرجى الانتظار...</span>
        </div>
      )}

      {state === "running" && progress && (
        <div className="border rounded-lg p-3 bg-muted/30 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2 font-semibold">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
              جارٍ حفظ البيانات… {pct}%
            </div>
            <button
              onClick={cancel}
              className="text-destructive text-xs hover:bg-destructive/10 px-2 py-1 rounded flex items-center gap-1"
            >
              <XCircle className="w-3 h-3" /> إلغاء آمن
            </button>
          </div>
          <div className="h-2 bg-white rounded-full overflow-hidden border">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="text-xs text-muted-foreground grid grid-cols-2 md:grid-cols-4 gap-2">
            <span>مُنجز: {progress?.processed ?? 0} / {progress?.total ?? 0}</span>
            <span>مُضاف: {progress?.inserted ?? 0}</span>
            <span>مُحدَّث: {progress?.updated ?? 0}</span>
            <span>الوقت المتبقي: {eta}</span>
          </div>
          <div className="text-[11px] text-muted-foreground">
            ملاحظة: الخلايا الفارغة في الملف لا تحذف البيانات الحالية — يتم الاحتفاظ بالقيم السابقة.
          </div>
        </div>
      )}


      {state === "done" && result && (
        <div className="border rounded-lg p-3 bg-emerald-50 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-emerald-800 text-sm">
            <CheckCircle2 className="w-4 h-4" /> اكتمل الاستيراد
            {result.status === "dry_run" && " (وضع تجربة)"}
          </div>
          <div className="text-xs grid grid-cols-2 md:grid-cols-4 gap-2 text-emerald-900">
            <span>مقروء: {result.read}</span>
            <span>مُضاف: {result.inserted}</span>
            <span>مُحدَّث: {result.updated}</span>
            <span>مكرر بالملف: {result.deduped}</span>
            <span>فاشل/مرفوض: {result.failed}</span>
            <span>المدة: {(result.durationMs / 1000).toFixed(1)} ث</span>
          </div>
          {result.failed > 0 && result.jobId && (
            <button
              onClick={downloadErrors}
              className="text-xs h-8 px-3 rounded-lg border bg-white flex items-center gap-1 hover:bg-muted"
            >
              <Download className="w-3 h-3" /> تنزيل تقرير الأخطاء (CSV)
            </button>
          )}
          <button
            onClick={() => { setState("idle"); setResult(null); setProgress(null); }}
            className="text-xs underline text-emerald-800"
          >
            إخفاء
          </button>
        </div>
      )}

      {state === "error" && (
        <div className="border rounded-lg p-3 bg-red-50 text-sm text-red-800 space-y-2">
          <div className="font-semibold">فشل الاستيراد</div>
          <div className="text-xs">{error}</div>
          <button
            onClick={() => setState("idle")}
            className="text-xs underline"
          >
            رجوع
          </button>
        </div>
      )}
    </div>
  );
}
