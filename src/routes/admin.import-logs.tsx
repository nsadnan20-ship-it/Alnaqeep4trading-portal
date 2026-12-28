import { createFileRoute } from "@tanstack/react-router";
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { buildCsv, downloadCsv } from "@/lib/csv-safe";
import { supabase } from "@/integrations/supabase/client";
import { Download, FileSpreadsheet, Loader2, CheckCircle2, XCircle, Ban, Clock, Undo2 } from "lucide-react";
import { undoImportJob } from "@/lib/import-upsert";
import { toast } from "sonner";


export const Route = createFileRoute("/admin/import-logs")({
  component: ImportLogs,
});

const STATUS_ICON: Record<string, React.ReactNode> = {
  queued: <Clock className="w-3 h-3" />,
  running: <Loader2 className="w-3 h-3 animate-spin" />,
  completed: <CheckCircle2 className="w-3 h-3" />,
  failed: <XCircle className="w-3 h-3" />,
  cancelled: <Ban className="w-3 h-3" />,
};

const STATUS_CLR: Record<string, string> = {
  queued: "bg-slate-100 text-slate-700",
  running: "bg-amber-100 text-amber-800",
  completed: "bg-emerald-100 text-emerald-800",
  failed: "bg-red-100 text-red-800",
  cancelled: "bg-slate-200 text-slate-600",
  rolled_back: "bg-amber-100 text-amber-800",
};


function ImportLogs() {
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("");

  const { data: jobs } = useQuery({
    queryKey: ["import-jobs", filter],
    queryFn: async () => {
      let q = supabase
        .from("import_jobs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      if (filter) q = q.eq("table_name", filter);
      return (await q).data ?? [];
    },
    refetchInterval: 3000,
  });

  const { data: rows } = useQuery({
    queryKey: ["import-job-rows", selected],
    enabled: !!selected,
    queryFn: async () =>
      (
        await supabase
          .from("import_job_rows")
          .select("*")
          .eq("job_id", selected!)
          .order("row_index", { ascending: true })
          .limit(500)
      ).data ?? [],
  });

  const exportJobRows = async (jobId: string) => {
    const { data } = await supabase
      .from("import_job_rows")
      .select("row_index, kind, reason, raw")
      .eq("job_id", jobId)
      .order("row_index", { ascending: true });
    const list = data ?? [];
    const csv = buildCsv(
      ["row_index", "kind", "reason", "raw"],
      list.map((r: any) => [r.row_index, r.kind, JSON.stringify(r.reason), JSON.stringify(r.raw ?? {})]),
    );
    downloadCsv(`import-${jobId}.csv`, csv);
  };

  const [undoing, setUndoing] = useState<string | null>(null);

  const undo = async (jobId: string) => {
    if (!confirm("سيتم إرجاع البيانات إلى ما كانت عليه قبل هذه العملية. متابعة؟")) return;
    setUndoing(jobId);
    try {
      const res = await undoImportJob(supabase, jobId);
      toast.success(`تم التراجع: استُرجع ${res.restored} صفًا وحُذف ${res.deleted}`);
    } catch (e: any) {
      toast.error(e?.message ?? "تعذّر التراجع");
    } finally {
      setUndoing(null);
    }
  };

  const cancel = async (jobId: string) => {
    if (!confirm("إلغاء العملية؟")) return;
    await supabase.from("import_jobs").update({
      status: "cancelled", cancelled_at: new Date().toISOString(),
    }).eq("id", jobId);
  };


  const uniqueTables = Array.from(new Set((jobs ?? []).map((j: any) => j.table_name)));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-primary" /> سجل عمليات الاستيراد
          </h2>
          <p className="text-xs text-muted-foreground">
            كل عملية استيراد في النظام تمر عبر المحرك الموحد وتُسجَّل هنا.
          </p>
        </div>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="h-9 border rounded-lg px-2 text-sm"
        >
          <option value="">كل الجداول</option>
          {uniqueTables.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>

      <div className="border rounded-xl bg-white overflow-hidden">
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted sticky top-0">
              <tr>
                <th className="p-2 text-right">الوقت</th>
                <th className="p-2">الجدول</th>
                <th className="p-2">الملف</th>
                <th className="p-2">الحالة</th>
                <th className="p-2">مقروء</th>
                <th className="p-2">مُضاف</th>
                <th className="p-2">مُحدَّث</th>
                <th className="p-2">مكرر</th>
                <th className="p-2">فاشل</th>
                <th className="p-2">المدة</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {(jobs ?? []).map((j: any) => (
                <tr key={j.id} className="border-t hover:bg-muted/30">
                  <td className="p-2 whitespace-nowrap">
                    {new Date(j.created_at).toLocaleString("ar-EG")}
                  </td>
                  <td className="p-2 font-mono text-[10px]">{j.table_name}</td>
                  <td className="p-2 truncate max-w-[160px]" title={j.file_name}>
                    {j.file_name || <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="p-2">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${STATUS_CLR[j.status]}`}>
                      {STATUS_ICON[j.status]} {j.status}
                    </span>
                  </td>
                  <td className="p-2 text-center">{j.rows_read}</td>
                  <td className="p-2 text-center text-emerald-700">{j.rows_inserted}</td>
                  <td className="p-2 text-center text-sky-700">{j.rows_updated}</td>
                  <td className="p-2 text-center text-amber-700">{j.rows_duplicated}</td>
                  <td className="p-2 text-center text-red-700">{j.rows_failed}</td>
                  <td className="p-2 text-center">
                    {j.duration_ms ? `${(j.duration_ms / 1000).toFixed(1)} ث` : "—"}
                  </td>
                  <td className="p-2 flex gap-1">
                    <button
                      onClick={() => setSelected(selected === j.id ? null : j.id)}
                      className="px-2 py-1 rounded border text-xs hover:bg-muted"
                    >
                      تفاصيل
                    </button>
                    {j.rows_failed > 0 && (
                      <button
                        onClick={() => exportJobRows(j.id)}
                        className="px-2 py-1 rounded border text-xs hover:bg-muted flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" /> CSV
                      </button>
                    )}
                    {(j.status === "queued" || j.status === "running") && (
                      <button
                        onClick={() => cancel(j.id)}
                        className="px-2 py-1 rounded border text-xs text-destructive hover:bg-destructive/10"
                      >
                        إلغاء
                      </button>
                    )}
                    {j.status === "completed" && j.mode !== "dry_run" && (
                      <button
                        onClick={() => undo(j.id)}
                        disabled={undoing === j.id}
                        className="px-2 py-1 rounded border text-xs text-amber-700 hover:bg-amber-50 flex items-center gap-1 disabled:opacity-50"
                        title="إعادة البيانات إلى ما كانت عليه قبل هذه العملية"
                      >
                        <Undo2 className="w-3 h-3" />
                        {undoing === j.id ? "جارٍ التراجع…" : "تراجع"}
                      </button>
                    )}
                    {j.status === "rolled_back" && (
                      <span className="px-2 py-1 rounded bg-amber-100 text-amber-800 text-[10px]">
                        تم التراجع
                      </span>
                    )}

                  </td>
                </tr>
              ))}
              {!jobs?.length && (
                <tr>
                  <td colSpan={11} className="p-6 text-center text-muted-foreground">
                    لا توجد عمليات استيراد بعد
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <div className="border rounded-xl bg-white overflow-hidden">
          <div className="p-3 border-b flex items-center justify-between">
            <div className="font-bold text-sm">تفاصيل الصفوف المرفوضة/الفاشلة</div>
            <button
              onClick={() => setSelected(null)}
              className="text-xs underline"
            >
              إغلاق
            </button>
          </div>
          <div className="max-h-80 overflow-auto text-xs">
            <table className="w-full">
              <thead className="bg-muted sticky top-0">
                <tr>
                  <th className="p-2">#</th>
                  <th className="p-2">النوع</th>
                  <th className="p-2">السبب</th>
                  <th className="p-2 text-right">البيانات الخام</th>
                </tr>
              </thead>
              <tbody>
                {(rows ?? []).map((r: any) => (
                  <tr key={r.id} className="border-t">
                    <td className="p-2 text-center">{r.row_index}</td>
                    <td className="p-2 text-center">{r.kind}</td>
                    <td className="p-2 text-red-700">{r.reason}</td>
                    <td className="p-2 font-mono text-[10px] break-all">
                      {JSON.stringify(r.raw)}
                    </td>
                  </tr>
                ))}
                {!rows?.length && (
                  <tr>
                    <td colSpan={4} className="p-4 text-center text-muted-foreground">
                      لا توجد صفوف مرفوضة
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
