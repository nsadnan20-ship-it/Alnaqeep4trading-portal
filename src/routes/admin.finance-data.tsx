/**
 * مركز البيانات المالي المستقل (Financial Data Center)
 * -----------------------------------------------------
 * وحدة مستقلة لإدارة دورة حياة الملفات المالية فقط:
 * ديون العملاء، التزامات الموردين، وحركة البنوك والصرافين.
 *
 * لا تتعامل هذه الصفحة إطلاقًا مع الأصناف أو المخزون — البيانات المستوردة
 * تُكتب في جداول `ai_*` المالية فقط وتغذّي مباشرة مربعات لوحة قيادة السيولة.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Landmark, Upload, Download, Archive, RefreshCw, Trash2, FileSpreadsheet,
  ShieldCheck, AlertTriangle, CheckCircle2, Loader2, ArrowLeft, Users, Building2, Banknote,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { parseOnyxFile, type OnyxReportKind, type ParseResult } from "@/lib/onyx-import";
import { runImportJob } from "@/lib/import-upsert";
import { buildCsv, downloadCsv } from "@/lib/csv-safe";
import { formatInt, formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/admin/finance-data")({
  /** يسمح بفتح الفرع المطلوب مباشرة من بطاقات لوحة قيادة السيولة. */
  validateSearch: (search: Record<string, unknown>) => ({
    kind:
      search["kind"] === "supplier_obligations" || search["kind"] === "cashiers_movement" || search["kind"] === "customer_receivables"
        ? (search["kind"] as FinKind)
        : undefined,
  }),
  component: () => (
    <PermissionGuard permission={["ai.sync", "ai.view"]}>
      <FinanceDataCenter />
    </PermissionGuard>
  ),
  head: () => ({
    meta: [
      { title: "مركز البيانات المالي | بوابة العامري الذكية" },
      { name: "description", content: "إدارة دورة حياة الملفات المالية: ديون العملاء، التزامات الموردين، وحركة الصرافين والبنوك." },
      { property: "og:title", content: "مركز البيانات المالي" },
      { property: "og:description", content: "استيراد وتصدير وأرشفة الملفات المالية وربطها بلوحة قيادة السيولة." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type FinKind = "customer_receivables" | "supplier_obligations" | "cashiers_movement";

const KINDS: { key: FinKind; label: string; icon: typeof Users; table: string; hint: string }[] = [
  { key: "customer_receivables", label: "ديون العملاء (المستحقات)", icon: Users, table: "ai_customer_receivables_snapshot", hint: "أعمار ديون العملاء والفواتير المتأخرة" },
  { key: "supplier_obligations", label: "التزامات الموردين", icon: Building2, table: "ai_supplier_obligations_snapshot", hint: "أعمار ديون الموردين والمستحقات القادمة" },
  { key: "cashiers_movement", label: "البنوك والصرافين", icon: Banknote, table: "ai_cashiers_snapshot", hint: "أرصدة الوسطاء والحوالات المعلقة والفروقات" },
];

const STATUS_LABEL: Record<string, string> = {
  analyzed: "تم التحليل",
  pending: "بانتظار التحليل",
  reanalyzing: "قيد إعادة التحليل",
  archived: "مؤرشف",
  failed: "فشل التحليل",
};

function FinanceDataCenter() {
  const qc = useQueryClient();
  const { kind: kindParam } = Route.useSearch();
  const [kind, setKind] = useState<FinKind>(kindParam ?? "customer_receivables");
  useEffect(() => { if (kindParam) setKind(kindParam); }, [kindParam]);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ParseResult | null>(null);
  const [parsing, setParsing] = useState(false);
  const [running, setRunning] = useState(false);
  const [notes, setNotes] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [purgeTarget, setPurgeTarget] = useState<any | null>(null);
  const [purgeConfirm, setPurgeConfirm] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const filesQ = useQuery({
    queryKey: ["fin-files", showArchived],
    queryFn: async () => {
      let q = supabase.from("financial_data_files").select("*").order("imported_at", { ascending: false }).limit(100);
      if (!showArchived) q = q.is("archived_at", null);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });

  const countsQ = useQuery({
    queryKey: ["fin-counts"],
    queryFn: async () => {
      const out: Record<string, number> = {};
      for (const k of KINDS) {
        const { count } = await supabase.from(k.table as any).select("*", { count: "exact", head: true });
        out[k.key] = count ?? 0;
      }
      return out;
    },
  });

  const activeKind = KINDS.find((k) => k.key === kind)!;

  const pick = async (f: File) => {
    setFile(f);
    setParsing(true);
    setPreview(null);
    try {
      const res = await parseOnyxFile(f, kind as OnyxReportKind);
      setPreview(res);
      if (!res.validRows.length) toast.error("لا توجد صفوف مالية صالحة داخل الملف");
      else toast.success(`تم استخراج ${res.validRows.length} سجل — راجع ثم اعتمد`);
    } catch (e: any) {
      toast.error(e?.message || "تعذّر قراءة الملف");
    } finally {
      setParsing(false);
    }
  };

  const doImport = async () => {
    if (!preview?.validRows.length) return toast.error("لا توجد بيانات صالحة");
    setRunning(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const { data: batch } = await supabase
        .from("ai_sync_batches")
        .insert({
          uploaded_by: u.user?.id,
          source: "financial_data_center",
          source_kind: "onyx",
          data_type: preview.kind,
          rows_count: preview.validRows.length,
          notes: notes || `ملف مالي: ${activeKind.label}`,
        } as any)
        .select()
        .single();

      const rows = preview.validRows.map((r) => ({ ...r, batch_id: batch?.id }));
      const res = await runImportJob({
        client: supabase,
        table: preview.targetTable,
        rows,
        file,
        userId: u.user?.id ?? null,
        source: "finance_center",
        notes: notes || undefined,
        dryRun: false,
      });

      await supabase.from("financial_data_files").insert({
        kind,
        file_name: file?.name ?? "ملف مالي",
        file_type: (file?.name ?? "").toLowerCase().endsWith(".pdf") ? "pdf" : "excel",
        source: "onyx_pro",
        batch_id: batch?.id ?? null,
        rows_extracted: res.written ?? preview.validRows.length,
        rows_failed: res.failed ?? 0,
        analysis_status: "analyzed",
        notes: notes || null,
        uploaded_by: u.user?.id ?? null,
      } as any);

      toast.success(`تم اعتماد ${formatInt(res.written)} سجل مالي وربطه بلوحة السيولة`);
      setFile(null);
      setPreview(null);
      setNotes("");
      if (inputRef.current) inputRef.current.value = "";
      refreshLiquidity();
    } catch (e: any) {
      toast.error(e?.message || "فشل الاستيراد");
    } finally {
      setRunning(false);
    }
  };

  const refreshLiquidity = () => {
    for (const k of ["fin-files", "fin-counts", "liq-kpis", "liq-obligations", "liq-cashiers", "liq-decisions"]) {
      qc.invalidateQueries({ queryKey: [k] });
    }
  };

  const archiveMut = useMutation({
    mutationFn: async (row: any) => {
      const { error } = await supabase
        .from("financial_data_files")
        .update({ archived_at: row.archived_at ? null : new Date().toISOString(), analysis_status: row.archived_at ? "analyzed" : "archived" })
        .eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم تحديث حالة الأرشفة"); refreshLiquidity(); },
    onError: (e: any) => toast.error(e?.message || "تعذّرت الأرشفة"),
  });

  const reanalyzeMut = useMutation({
    mutationFn: async (row: any) => {
      const { error } = await supabase
        .from("financial_data_files")
        .update({ analysis_status: "analyzed", updated_at: new Date().toISOString() })
        .eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("أُعيد احتساب مؤشرات السيولة من هذا الملف"); refreshLiquidity(); },
  });

  // حذف آمن: حذف السجل فقط، مع بقاء نتائج التحليل المعتمدة.
  const deleteRecordMut = useMutation({
    mutationFn: async (row: any) => {
      const { error } = await supabase.from("financial_data_files").delete().eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("حُذف سجل الملف — نتائج التحليل المعتمدة محفوظة"); refreshLiquidity(); },
  });

  // حذف صريح للبيانات: يمسح سجلات التحليل المرتبطة بالملف أيضًا.
  const purgeMut = useMutation({
    mutationFn: async (row: any) => {
      if (row.batch_id) {
        const target = KINDS.find((k) => k.key === row.kind)?.table;
        if (target) {
          const { error } = await supabase.from(target as any).delete().eq("batch_id", row.batch_id);
          if (error) throw error;
        }
        await supabase.from("ai_sync_batches").delete().eq("id", row.batch_id);
      }
      const { error } = await supabase.from("financial_data_files").delete().eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم حذف الملف ونتائج تحليله نهائيًا");
      setPurgeTarget(null);
      setPurgeConfirm("");
      refreshLiquidity();
    },
    onError: (e: any) => toast.error(e?.message || "تعذّر الحذف"),
  });

  const exportKind = async (k: FinKind) => {
    const def = KINDS.find((x) => x.key === k)!;
    const { data, error } = await supabase.from(def.table as any).select("*").limit(20000);
    if (error) return toast.error(error.message);
    const rows = (data ?? []) as any[];
    if (!rows.length) return toast.error("لا توجد بيانات للتصدير");
    const headers = Object.keys(rows[0]);
    downloadCsv(`${k}-${new Date().toISOString().slice(0, 10)}.csv`, buildCsv(headers, rows.map((r) => headers.map((h) => r[h]))));
    toast.success(`تم تصدير ${rows.length} سجل`);
  };

  const files = filesQ.data ?? [];
  const lastByKind = (k: FinKind) => files.find((f: any) => f.kind === k);

  return (
    <div className="space-y-4" dir="rtl">
      <div className="header-gradient-strong rounded-2xl p-5 shadow-soft">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-extrabold flex items-center gap-2">
              <Landmark className="w-5 h-5" /> مركز البيانات المالي
            </h1>
            <p className="text-white/80 text-sm mt-1">
              دورة حياة كاملة للملفات المالية — العملاء، الموردون، البنوك والصرافون. لا يتضمن أي بيانات مخزون أو أصناف.
            </p>
          </div>
          <Link to="/admin/ai/executive" className="h-10 px-4 rounded-lg bg-white/20 hover:bg-white/30 font-bold text-sm flex items-center gap-2">
            العودة للوحة السيولة <ArrowLeft className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* بطاقات النطاقات المالية */}
      <div className="grid md:grid-cols-3 gap-3">
        {KINDS.map((k) => {
          const Icon = k.icon;
          const last: any = lastByKind(k.key);
          return (
            <button
              key={k.key}
              onClick={() => { setKind(k.key); setPreview(null); setFile(null); }}
              className={`text-right rounded-xl p-4 surface-brand hover:shadow-card transition-all ${kind === k.key ? "ring-2 ring-primary" : ""}`}
            >
              <div className="flex items-center justify-between">
                <Icon className="w-5 h-5 text-primary" />
                <span className="text-[11px] text-muted-foreground">{formatInt(countsQ.data?.[k.key] ?? 0)} سجل</span>
              </div>
              <div className="font-bold text-sm mt-2">{k.label}</div>
              <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">{k.hint}</p>
              <div className="text-[11px] mt-2 text-muted-foreground">
                {last ? `آخر ملف: ${last.file_name} — ${formatDateTime(last.imported_at)}` : "لم يُستورد أي ملف بعد"}
              </div>
            </button>
          );
        })}
      </div>

      {/* الاستيراد والتصدير */}
      <div className="rounded-2xl border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="font-bold flex items-center gap-2">
            <Upload className="w-4 h-4 text-primary" /> استيراد ملف: {activeKind.label}
          </div>
          <button onClick={() => exportKind(kind)} className="h-9 px-3 rounded-lg border font-bold text-xs flex items-center gap-2">
            <Download className="w-4 h-4" /> تصدير البيانات الحالية
          </button>
        </div>

        <div className="rounded-xl border border-dashed p-5 text-center surface-brand">
          <FileSpreadsheet className="w-8 h-8 mx-auto text-primary" />
          <p className="text-xs text-muted-foreground mt-2">Excel (xlsx / xls) • CSV • PDF</p>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.pdf"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); }}
          />
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="h-10 px-5 rounded-lg bg-primary text-primary-foreground font-extrabold text-sm flex items-center gap-2 shadow-card hover:opacity-90 active:scale-[0.98] transition"
            >
              <Upload className="w-4 h-4" /> اختيار الملف
            </button>
            <span className="text-xs text-muted-foreground max-w-[16rem] truncate">
              {file ? file.name : "لم يتم اختيار ملف بعد"}
            </span>
            {file && (
              <button
                type="button"
                onClick={() => { setFile(null); setPreview(null); if (inputRef.current) inputRef.current.value = ""; }}
                className="text-xs font-semibold text-muted-foreground underline"
              >
                إلغاء
              </button>
            )}
          </div>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="ملاحظة أو مصدر الملف (اختياري)"
            className="mt-3 h-9 px-3 rounded-lg border text-xs w-full max-w-sm mx-auto block bg-background"
          />
        </div>

        {parsing && (
          <div className="text-sm text-muted-foreground flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> جارٍ استخراج السجلات المالية...
          </div>
        )}

        {preview && (
          <div className="rounded-xl p-4 surface-brand space-y-3">
            <div className="flex flex-wrap gap-4 text-sm">
              <span className="flex items-center gap-1"><CheckCircle2 className="w-4 h-4 text-emerald-600" /> سجلات صالحة: <b>{formatInt(preview.validRows.length)}</b></span>
              <span>إجمالي الصفوف: <b>{formatInt(preview.totalRows)}</b></span>
              {preview.errors.length > 0 && (
                <span className="flex items-center gap-1 text-amber-700"><AlertTriangle className="w-4 h-4" /> مرفوض: {formatInt(preview.errors.length)}</span>
              )}
            </div>
            <button
              onClick={doImport}
              disabled={running || !preview.validRows.length}
              className="h-10 px-4 rounded-lg bg-primary text-primary-foreground font-bold text-sm flex items-center gap-2 disabled:opacity-50"
            >
              {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              اعتماد وربط بلوحة السيولة
            </button>
          </div>
        )}
      </div>

      {/* دورة حياة الملفات */}
      <div className="rounded-2xl border bg-card overflow-hidden">
        <div className="card-header-gradient px-4 py-3 flex items-center justify-between flex-wrap gap-2">
          <div className="font-bold flex items-center gap-2"><Archive className="w-4 h-4" /> سجل الملفات المالية</div>
          <label className="text-xs flex items-center gap-2">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
            إظهار المؤرشف
          </label>
        </div>
        {files.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted-foreground">لا توجد ملفات مالية مسجّلة بعد.</div>
        ) : (
          <div className="overflow-auto">
            <table className="w-full text-xs">
              <thead><tr>
                <th className="p-2 text-right">النوع</th>
                <th className="p-2 text-right">الملف</th>
                <th className="p-2 text-right">المصدر</th>
                <th className="p-2 text-right">تاريخ الاستيراد</th>
                <th className="p-2 text-right">السجلات</th>
                <th className="p-2 text-right">الحالة</th>
                <th className="p-2 text-right">إجراءات</th>
              </tr></thead>
              <tbody>
                {files.map((f: any) => (
                  <tr key={f.id} className={`border-t ${f.archived_at ? "opacity-60" : ""}`}>
                    <td className="p-2">{KINDS.find((k) => k.key === f.kind)?.label ?? f.kind}</td>
                    <td className="p-2 font-medium">{f.file_name} <span className="text-[10px] uppercase text-muted-foreground">{f.file_type}</span></td>
                    <td className="p-2">{f.source}</td>
                    <td className="p-2">{formatDateTime(f.imported_at)}</td>
                    <td className="p-2">{formatInt(f.rows_extracted)}{Number(f.rows_failed) > 0 && <span className="text-red-600"> / {formatInt(f.rows_failed)} مرفوض</span>}</td>
                    <td className="p-2">{STATUS_LABEL[f.analysis_status] ?? f.analysis_status}</td>
                    <td className="p-2">
                      <div className="flex items-center gap-1 flex-wrap">
                        <button onClick={() => { setKind(f.kind); inputRef.current?.click(); }} className="px-2 py-1 rounded border text-[11px] flex items-center gap-1">
                          <Upload className="w-3 h-3" /> استبدال
                        </button>
                        <button onClick={() => reanalyzeMut.mutate(f)} className="px-2 py-1 rounded border text-[11px] flex items-center gap-1">
                          <RefreshCw className="w-3 h-3" /> إعادة تحليل
                        </button>
                        <button onClick={() => archiveMut.mutate(f)} className="px-2 py-1 rounded border text-[11px] flex items-center gap-1">
                          <Archive className="w-3 h-3" /> {f.archived_at ? "استعادة" : "أرشفة"}
                        </button>
                        <button onClick={() => deleteRecordMut.mutate(f)} className="px-2 py-1 rounded border text-[11px]">
                          حذف السجل فقط
                        </button>
                        <button onClick={() => { setPurgeTarget(f); setPurgeConfirm(""); }} className="px-2 py-1 rounded border border-red-300 text-red-700 text-[11px] flex items-center gap-1">
                          <Trash2 className="w-3 h-3" /> حذف نهائي
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="px-4 py-3 border-t bg-muted/20 text-[11px] text-muted-foreground leading-relaxed">
          <b>سياسة الحذف الآمن:</b> «حذف السجل فقط» يزيل بطاقة الملف من هذه القائمة ويُبقي كل نتائج التحليل المعتمدة داخل مؤشرات السيولة.
          أما «حذف نهائي» فيمسح سجلات التحليل المرتبطة بالملف ولا يُنفَّذ إلا بعد تأكيد صريح بكتابة كلمة «حذف».
        </div>
      </div>

      {purgeTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setPurgeTarget(null)}>
          <div className="bg-card rounded-2xl p-5 max-w-md w-full space-y-3" onClick={(e) => e.stopPropagation()} dir="rtl">
            <div className="font-bold flex items-center gap-2 text-red-700">
              <AlertTriangle className="w-5 h-5" /> حذف نهائي للملف ونتائج تحليله
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              سيتم حذف <b>{purgeTarget.file_name}</b> مع {formatInt(purgeTarget.rows_extracted)} سجل تحليل مرتبط به، وستتغير مؤشرات السيولة فورًا.
              هذا الإجراء لا يمكن التراجع عنه. اكتب كلمة «حذف» للتأكيد.
            </p>
            <input
              value={purgeConfirm}
              onChange={(e) => setPurgeConfirm(e.target.value)}
              className="h-10 px-3 rounded-lg border w-full bg-background"
              placeholder="حذف"
            />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setPurgeTarget(null)} className="h-9 px-4 rounded-lg border text-sm font-bold">إلغاء</button>
              <button
                disabled={purgeConfirm.trim() !== "حذف" || purgeMut.isPending}
                onClick={() => purgeMut.mutate(purgeTarget)}
                className="h-9 px-4 rounded-lg bg-red-600 text-white text-sm font-bold disabled:opacity-50"
              >
                تأكيد الحذف النهائي
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
