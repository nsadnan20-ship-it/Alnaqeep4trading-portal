import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { buildCsv, downloadCsv } from "@/lib/csv-safe";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Upload, Trash2, FileSpreadsheet, AlertTriangle, CheckCircle2, Database, ShieldCheck, Loader2, XCircle, Download, FlaskConical } from "lucide-react";
import { parseOnyxFile, KIND_LABEL, TARGET_TABLE, type OnyxReportKind, type ParseResult } from "@/lib/onyx-import";
import { assertWriteAllowed, canonicalizeRows } from "@/lib/platform/ssot";
import { runImportJob, type ImportProgress, type ImportJobResult } from "@/lib/import-upsert";

export const Route = createFileRoute("/admin/ai/sync")({
  component: AiSync,
});

const KINDS = Object.keys(KIND_LABEL) as OnyxReportKind[];

function AiSync() {
  const qc = useQueryClient();
  const [kind, setKind] = useState<OnyxReportKind>("sales_by_item");
  const [file, setFile] = useState<File | null>(null);
  const [notes, setNotes] = useState("");
  const [preview, setPreview] = useState<ParseResult | null>(null);
  const [parsing, setParsing] = useState(false);

  const { data: batches } = useQuery({
    queryKey: ["ai-batches"],
    queryFn: async () =>
      (await supabase.from("ai_sync_batches").select("*").order("created_at", { ascending: false }).limit(100)).data ?? [],
  });

  const counts = useQuery({
    queryKey: ["ai-counts"],
    queryFn: async () => {
      const tables = ["ai_products_snapshot", "ai_stock_snapshot", "ai_sales_snapshot", "ai_customers_snapshot", "ai_stock_movements_snapshot", "ai_purchases_snapshot", "ai_supplier_obligations_snapshot", "ai_customer_receivables_snapshot", "ai_cashiers_snapshot"] as const;
      const out: Record<string, number> = {};
      for (const t of tables) {
        const { count } = await supabase.from(t as any).select("*", { count: "exact", head: true });
        out[t] = count ?? 0;
      }
      return out;
    },
  });

  const doParse = async (f: File, k: OnyxReportKind) => {
    setParsing(true);
    try {
      const res = await parseOnyxFile(f, k);
      setPreview(res);
      if (!res.validRows.length) toast.error("لا توجد صفوف صالحة للاستيراد");
      else toast.success(`تم قراءة ${res.validRows.length} صف — راجع المعاينة ثم اعتمد`);
    } catch (e: any) {
      toast.error(e?.message || "تعذّر قراءة الملف");
    } finally {
      setParsing(false);
    }
  };

  // Progress + cancel state for live import UI
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [runResult, setRunResult] = useState<ImportJobResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const runImport = async (dryRun: boolean) => {
    if (!preview || !preview.validRows.length) {
      toast.error("لا توجد بيانات صالحة");
      return;
    }
    const { data: u } = await supabase.auth.getUser();
    // Create ai_sync_batches record for backward-compat dashboards
    const { data: batch } = await supabase
      .from("ai_sync_batches")
      .insert({
        uploaded_by: u.user?.id,
        source: "onyx_pro",
        source_kind: "onyx",
        data_type: preview.kind,
        rows_count: preview.validRows.length,
        notes: notes || `استيراد ${KIND_LABEL[preview.kind]}${dryRun ? " (وضع تجربة)" : ""}`,
      } as any)
      .select()
      .single();
    // بوابة SSOT: مسار أونكس تحليلي معزول + مفاتيح تجارية قياسية.
    assertWriteAllowed(preview.targetTable, "onyx_pro");
    const rows = canonicalizeRows(
      preview.validRows.map((r) => ({ ...r, batch_id: batch?.id })),
    );

    const controller = new AbortController();
    abortRef.current = controller;
    setProgress({ processed: 0, total: rows.length, inserted: 0, updated: 0, failed: 0, etaMs: null });
    setRunResult(null);
    try {
      const res = await runImportJob({
        client: supabase,
        table: preview.targetTable,
        rows,
        file,
        userId: u.user?.id ?? null,
        source: "ui",
        notes: notes || undefined,
        dryRun,
        signal: controller.signal,
        onProgress: (p) => setProgress(p),
      });
      setRunResult(res);
      toast.success(
        dryRun
          ? `وضع تجربة — ${res.read} صف مقروء، ${res.deduped} مكرر، ${res.failed} مرفوض`
          : `تم استيراد ${res.written} صف (مُضاف ${res.inserted} • مُحدَّث ${res.updated})` +
            (res.deduped ? ` • دمج ${res.deduped} مكرر داخل الملف` : ""),
      );
      if (!dryRun) {
        setPreview(null);
        setFile(null);
        setNotes("");
        qc.invalidateQueries({ queryKey: ["ai-batches"] });
        qc.invalidateQueries({ queryKey: ["ai-counts"] });
        qc.invalidateQueries({ queryKey: ["ai-dash"] });
        qc.invalidateQueries({ queryKey: ["ai-reports"] });
        qc.invalidateQueries({ queryKey: ["import-jobs"] });
      }
    } catch (e: any) {
      toast.error(e?.message ?? "فشل الاستيراد");
    } finally {
      abortRef.current = null;
      setTimeout(() => setProgress(null), 1500);
    }
  };

  const cancelImport = async () => {
    abortRef.current?.abort();
    if (runResult?.jobId) {
      await supabase.from("import_jobs").update({
        status: "cancelled", cancelled_at: new Date().toISOString(),
      }).eq("id", runResult.jobId);
    }
  };

  const downloadErrors = async () => {
    if (!runResult?.jobId) return;
    const { data } = await supabase
      .from("import_job_rows")
      .select("row_index, kind, reason, raw")
      .eq("job_id", runResult.jobId);
    const csv = buildCsv(
      ["row_index", "kind", "reason", "raw"],
      (data ?? []).map((r: any) => [r.row_index, r.kind, JSON.stringify(r.reason), JSON.stringify(r.raw ?? {})]),
    );
    downloadCsv(`import-errors-${runResult.jobId}.csv`, csv);
  };


  const delBatch = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("ai_sync_batches").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم الحذف");
      qc.invalidateQueries({ queryKey: ["ai-batches"] });
      qc.invalidateQueries({ queryKey: ["ai-counts"] });
    },
  });

  const purgeKind = useMutation({
    mutationFn: async (sk: "demo" | "onyx" | "manual") => {
      const { error } = await supabase.from("ai_sync_batches").delete().eq("source_kind", sk);
      if (error) throw error;
    },
    onSuccess: (_d, sk) => {
      toast.success(`تم حذف كل بيانات: ${sk}`);
      qc.invalidateQueries({ queryKey: ["ai-batches"] });
      qc.invalidateQueries({ queryKey: ["ai-counts"] });
    },
  });

  const bySource = useMemo(() => {
    const m: Record<string, { count: number; rows: number }> = {};
    for (const b of batches ?? []) {
      const k = (b as any).source_kind || "manual";
      if (!m[k]) m[k] = { count: 0, rows: 0 };
      m[k].count++;
      m[k].rows += Number(b.rows_count || 0);
    }
    return m;
  }, [batches]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border p-4 bg-gradient-to-l from-emerald-50 to-white">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
          <div className="text-sm text-emerald-900">
            <div className="font-bold mb-1">استيراد من Onyx Pro 8.2 — بيئة تحليل معزولة</div>
            جميع البيانات المستوردة تُحفظ حصراً في جداول <code className="bg-white px-1 rounded">ai_*</code> ولا تمس أي جدول من بوابة العامري (المنتجات، العملاء، الطلبات). يتم استخراج البيانات من الملف ثم يُتخلَّص منه فوراً — لا يتم تخزين ملفات Excel داخل النظام.
          </div>
        </div>
      </div>

      {/* Data sources overview */}
      <div className="rounded-xl border p-4 bg-white">
        <div className="font-bold mb-3 flex items-center gap-2"><Database className="w-4 h-4" /> مصادر البيانات الحالية داخل نظام الذكاء الاصطناعي</div>
        <div className="grid md:grid-cols-3 gap-2 text-sm">
          {(["onyx", "demo", "manual"] as const).map((k) => (
            <div key={k} className="border rounded-lg p-3 flex items-center justify-between">
              <div>
                <div className="font-semibold">{k === "onyx" ? "مستورد من Onyx" : k === "demo" ? "بيانات تجريبية" : "استيراد يدوي"}</div>
                <div className="text-xs text-muted-foreground">{bySource[k]?.count ?? 0} دفعة • {bySource[k]?.rows ?? 0} صف</div>
              </div>
              {(bySource[k]?.count ?? 0) > 0 && (
                <button
                  onClick={() => { if (confirm(`حذف كل بيانات ${k}؟ لا يمكن التراجع.`)) purgeKind.mutate(k); }}
                  className="text-destructive hover:bg-destructive/10 px-2 py-1 rounded text-xs flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" /> حذف الكل
                </button>
              )}
            </div>
          ))}
        </div>
        {counts.data && (
          <div className="mt-3 grid grid-cols-2 md:grid-cols-6 gap-2 text-xs">
            {Object.entries(counts.data).map(([t, n]) => (
              <div key={t} className="border rounded p-2 bg-muted/30">
                <div className="text-muted-foreground truncate" title={t}>{t.replace("ai_", "").replace("_snapshot", "")}</div>
                <div className="font-bold">{n.toLocaleString("ar-EG")}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Import */}
      <div className="rounded-xl border p-4 bg-white">
        <div className="font-bold mb-3 flex items-center gap-2"><FileSpreadsheet className="w-4 h-4" /> رفع ملف Onyx</div>
        <div className="grid md:grid-cols-3 gap-3">
          <div>
            <label className="text-xs text-muted-foreground">نوع التقرير</label>
            <select
              value={kind}
              onChange={(e) => { setKind(e.target.value as OnyxReportKind); setPreview(null); }}
              className="w-full h-10 border rounded-lg px-2"
            >
              {KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
            <div className="text-[11px] text-muted-foreground mt-1">الهدف: {TARGET_TABLE[kind]}</div>
          </div>
          <div className="md:col-span-2">
            <label className="text-xs text-muted-foreground">ملف Excel أو CSV أو PDF (يتم تحليل الأعمدة تلقائيًا)</label>
            <input
              type="file"
              accept=".xlsx,.xls,.csv,.pdf,application/pdf"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                setPreview(null);
                if (f) doParse(f, kind);
              }}
              className="w-full h-10 border rounded-lg px-2"
            />
          </div>
        </div>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="ملاحظات (اختياري)"
          className="w-full border rounded-lg p-2 mt-3 text-sm"
          rows={2}
        />
        {parsing && <div className="text-sm text-muted-foreground mt-2">جارٍ تحليل الملف...</div>}
      </div>

      {/* Preview */}
      {preview && (
        <div className="rounded-xl border bg-white overflow-hidden">
          <div className="p-4 border-b flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                معاينة الاستيراد — {KIND_LABEL[preview.kind]}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                صف العناوين: {preview.headerRow} • إجمالي الصفوف: {preview.totalRows} • صالح: {preview.validRows.length} • أخطاء: {preview.errors.length}
              </div>
            </div>
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={() => { setPreview(null); setFile(null); }}
                disabled={!!progress}
                className="h-10 px-3 border rounded-lg text-sm hover:bg-muted disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                disabled={!preview.validRows.length || !!progress}
                onClick={() => runImport(true)}
                className="h-10 px-4 rounded-lg border font-bold text-sm disabled:opacity-50 flex items-center gap-1 hover:bg-muted"
                title="تحليل الملف بدون تعديل قاعدة البيانات"
              >
                <FlaskConical className="w-4 h-4" /> وضع تجربة
              </button>
              <button
                disabled={!preview.validRows.length || !!progress}
                onClick={() => runImport(false)}
                className="h-10 px-4 rounded-lg bg-primary text-primary-foreground font-bold text-sm disabled:opacity-50 flex items-center gap-1"
              >
                <Upload className="w-4 h-4" />
                {progress ? "جارٍ الاستيراد..." : `اعتماد واستيراد ${preview.validRows.length} صف`}
              </button>
            </div>
          </div>

          {/* Live progress bar */}
          {progress && (
            <div className="px-4 py-3 border-b bg-muted/30 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2 font-semibold">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  التقدم: {progress.total ? Math.round((progress.processed / progress.total) * 100) : 0}%
                </div>
                <button
                  onClick={cancelImport}
                  className="text-destructive text-xs hover:bg-destructive/10 px-2 py-1 rounded flex items-center gap-1"
                >
                  <XCircle className="w-3 h-3" /> إلغاء آمن
                </button>
              </div>
              <div className="h-2 bg-white rounded-full overflow-hidden border">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${progress.total ? (progress.processed / progress.total) * 100 : 0}%` }}
                />
              </div>
              <div className="text-xs text-muted-foreground grid grid-cols-2 md:grid-cols-4 gap-2">
                <span>مُنجز: {progress.processed} / {progress.total}</span>
                <span>مُضاف: {progress.inserted}</span>
                <span>مُحدَّث: {progress.updated}</span>
                <span>الوقت المتبقي: {progress.etaMs ? `${Math.ceil(progress.etaMs / 1000)} ث` : "—"}</span>
              </div>
            </div>
          )}

          {/* Final result */}
          {runResult && !progress && (
            <div className="px-4 py-3 border-b bg-emerald-50 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-emerald-800 text-sm">
                <CheckCircle2 className="w-4 h-4" /> اكتمل — {runResult.status === "dry_run" ? "وضع تجربة" : "الاستيراد"}
              </div>
              <div className="text-xs grid grid-cols-2 md:grid-cols-4 gap-2 text-emerald-900">
                <span>مقروء: {runResult.read}</span>
                <span>مُضاف: {runResult.inserted}</span>
                <span>مُحدَّث: {runResult.updated}</span>
                <span>مكرر بالملف: {runResult.deduped}</span>
                <span>فاشل/مرفوض: {runResult.failed}</span>
                <span>المدة: {(runResult.durationMs / 1000).toFixed(1)} ث</span>
              </div>
              {runResult.failed > 0 && (
                <button
                  onClick={downloadErrors}
                  className="text-xs h-8 px-3 rounded-lg border bg-white flex items-center gap-1 hover:bg-muted"
                >
                  <Download className="w-3 h-3" /> تنزيل تقرير الأخطاء (CSV)
                </button>
              )}
            </div>
          )}


          {Object.keys(preview.detectedColumns).length > 0 && (
            <div className="px-4 py-3 border-b bg-muted/30">
              <div className="text-xs font-bold mb-1">الأعمدة المكتشفة تلقائيًا:</div>
              <div className="flex flex-wrap gap-2">
                {Object.entries(preview.detectedColumns).map(([field, header]) => (
                  <span key={field} className="text-xs bg-white border rounded px-2 py-1">
                    <span className="text-emerald-700 font-mono">{field}</span>
                    <span className="text-muted-foreground"> ← </span>
                    <span>{header}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {preview.errors.length > 0 && (
            <div className="px-4 py-3 border-b bg-amber-50">
              <div className="text-xs font-bold mb-1 flex items-center gap-1 text-amber-800">
                <AlertTriangle className="w-3 h-3" /> صفوف تم تجاوزها ({preview.errors.length}) — لن توقف الاستيراد
              </div>
              <div className="max-h-32 overflow-auto text-xs space-y-0.5">
                {preview.errors.slice(0, 50).map((e, i) => (
                  <div key={i} className="text-amber-900">صف {e.row}: {e.reason}</div>
                ))}
                {preview.errors.length > 50 && <div className="text-muted-foreground">... و {preview.errors.length - 50} أخرى</div>}
              </div>
            </div>
          )}

          {preview.validRows.length > 0 && (
            <div className="max-h-80 overflow-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted sticky top-0">
                  <tr>
                    {Object.keys(preview.validRows[0]).map((k) => <th key={k} className="p-2 text-right">{k}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {preview.validRows.slice(0, 50).map((r, i) => (
                    <tr key={i} className="border-t">
                      {Object.values(r).map((v: any, j) => <td key={j} className="p-2">{v === null ? "—" : String(v)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.validRows.length > 50 && (
                <div className="p-2 text-center text-xs text-muted-foreground">
                  ... و {preview.validRows.length - 50} صف إضافي سيتم استيراده
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Batches */}
      <div className="rounded-xl border bg-white">
        <div className="p-3 border-b font-bold text-sm">دفعات المزامنة السابقة</div>
        <div className="divide-y">
          {(batches ?? []).map((b: any) => (
            <div key={b.id} className="flex items-center justify-between p-3 text-sm gap-2">
              <div className="min-w-0">
                <div className="font-semibold flex items-center gap-2 flex-wrap">
                  <span>{KIND_LABEL[b.data_type as OnyxReportKind] || b.data_type}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-muted">{b.rows_count} صف</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${b.source_kind === "onyx" ? "bg-emerald-100 text-emerald-800" : b.source_kind === "demo" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"}`}>
                    {b.source_kind === "onyx" ? "Onyx" : b.source_kind === "demo" ? "تجريبي" : "يدوي"}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  {new Date(b.created_at).toLocaleString("ar-EG")} {b.notes ? `• ${b.notes}` : ""}
                </div>
              </div>
              <button
                onClick={() => { if (confirm("حذف هذه الدفعة وكل بياناتها؟")) delBatch.mutate(b.id); }}
                className="text-destructive hover:bg-destructive/10 p-2 rounded shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          {!batches?.length && <div className="p-6 text-center text-sm text-muted-foreground">لا توجد دفعات بعد</div>}
        </div>
      </div>
    </div>
  );
}
