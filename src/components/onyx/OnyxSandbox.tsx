/**
 * لوحة بيئة أونكس المعزولة — رفع الملف، التحليل الرأسي، ثم المطابقة الاختيارية.
 * قاعدة صارمة: التحليل لا يقرأ أي بيانات حية، والمطابقة عملية صريحة منفصلة
 * لا تُنفَّذ إلا بضغط المستخدم على «تطبيق المطابقة».
 */
import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { FileSpreadsheet, GitCompareArrows, Loader2, Trash2, Upload } from "lucide-react";
import {
  applyOnyxReconcile, createOnyxDataset, deleteOnyxDataset, getOnyxDatasetRows,
  listOnyxDatasets, listOnyxReconcileRuns, previewOnyxReconcile,
  type OnyxReconcileSummary,
} from "@/lib/onyx-sandbox.functions";
import { parseOnyxFile, type OnyxKindChoice } from "@/lib/onyx/parse-file";
import { analyzeOnyxDataset, type OnyxRow } from "@/lib/onyx/sandbox-analysis";
import { OnyxAnalysisDashboard } from "./OnyxAnalysisDashboard";

const KIND_LABEL: Record<string, string> = {
  auto: "اكتشاف تلقائي",
  products: "أصناف",
  stock: "مخزون",
  sales: "مبيعات",
  purchases: "مشتريات",
  customers: "عملاء",
};

export function OnyxSandbox() {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<OnyxKindChoice>("auto");
  const [busy, setBusy] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [preview, setPreview] = useState<OnyxReconcileSummary | null>(null);

  const createFn = useServerFn(createOnyxDataset);
  const listFn = useServerFn(listOnyxDatasets);
  const rowsFn = useServerFn(getOnyxDatasetRows);
  const delFn = useServerFn(deleteOnyxDataset);
  const previewFn = useServerFn(previewOnyxReconcile);
  const applyFn = useServerFn(applyOnyxReconcile);
  const runsFn = useServerFn(listOnyxReconcileRuns);

  const datasets = useQuery({ queryKey: ["onyx-datasets"], queryFn: () => listFn() });
  const runs = useQuery({ queryKey: ["onyx-runs"], queryFn: () => runsFn() });

  const rows = useQuery({
    queryKey: ["onyx-dataset-rows", activeId],
    enabled: !!activeId,
    queryFn: () => rowsFn({ data: { dataset_id: activeId! } }),
  });

  const analysis = useMemo(
    () => (rows.data?.length ? analyzeOnyxDataset(rows.data as OnyxRow[]) : null),
    [rows.data],
  );
  const activeName = datasets.data?.find((d) => d.id === activeId)?.name ?? "";

  async function onFile(file: File) {
    setBusy(true);
    try {
      const parsed = await parseOnyxFile(file, kind);
      if (!parsed.rows.length) {
        toast.error("لم يُعثر على صفوف صالحة داخل الملف");
        return;
      }
      const res = await createFn({
        data: {
          name: file.name.replace(/\.[^.]+$/, ""),
          file_name: file.name,
          kind: kind === "auto" ? "mixed" : kind,
          notes: parsed.sheets.map((s) => `${s.name}: ${s.rows} (${KIND_LABEL[s.kind]})`).join(" | ").slice(0, 500),
          rows: parsed.rows.slice(0, 20000).map((r) => ({
            kind: r.kind,
            sku: r.sku ?? null, name: r.name ?? null, category: r.category ?? null,
            warehouse: r.warehouse ?? null, customer: r.customer ?? null, supplier: r.supplier ?? null,
            quantity: r.quantity ?? null, price: r.price ?? null, cost: r.cost ?? null,
            amount: r.amount ?? null, doc_date: r.doc_date ?? null,
          })),
        },
      });
      toast.success(`تم استيراد ${res.rows} صفًا إلى البيئة المعزولة`);
      setActiveId(res.dataset_id);
      setPreview(null);
      void qc.invalidateQueries({ queryKey: ["onyx-datasets"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر تحليل الملف");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const doPreview = useMutation({
    mutationFn: () => previewFn({ data: { dataset_id: activeId! } }),
    onSuccess: (r) => {
      setPreview(r);
      toast.success("تم إنشاء تقرير الفروقات (بدون أي تعديل)");
      void qc.invalidateQueries({ queryKey: ["onyx-runs"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const doApply = useMutation({
    mutationFn: () => applyFn({ data: { dataset_id: activeId! } }),
    onSuccess: (r) => {
      toast.success(`تم تطبيق المطابقة على ${r.applied ?? 0} صنفًا`);
      setPreview(null);
      void qc.invalidateQueries({ queryKey: ["onyx-runs"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4" dir="rtl">
      <div className="rounded-2xl border bg-card p-4 space-y-3">
        <h3 className="font-bold flex items-center gap-2"><FileSpreadsheet className="w-4 h-4" /> بيئة أونكس المعزولة</h3>
        <p className="text-sm text-muted-foreground">
          ارفع ملف أونكس برو (Excel / CSV). يُخزَّن الملف في مساحة تحليلية مستقلة تمامًا،
          ويُحلَّل داخلها فقط. لا يُكتب أي رقم في المخزون أو الأسعار الحية إلا عبر «تطبيق المطابقة» يدويًا.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="rounded-lg border px-3 py-2 text-sm bg-background"
            value={kind}
            onChange={(e) => setKind(e.target.value as OnyxKindChoice)}
          >
            {Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground px-4 py-2 text-sm font-bold disabled:opacity-60"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            رفع ملف أونكس وتحليله
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); }}
          />
        </div>
      </div>

      {/* الملفات المستوردة */}
      <div className="rounded-2xl border bg-card p-4 space-y-2">
        <h4 className="font-bold text-sm">الملفات المحلَّلة</h4>
        {!datasets.data?.length && <div className="text-sm text-muted-foreground">لا توجد ملفات بعد</div>}
        <div className="space-y-2">
          {datasets.data?.map((d) => (
            <div
              key={d.id}
              className={`flex items-center justify-between gap-2 rounded-xl border p-2 ${activeId === d.id ? "border-primary bg-primary/5" : ""}`}
            >
              <button type="button" className="text-right flex-1" onClick={() => { setActiveId(d.id); setPreview(null); }}>
                <div className="font-medium text-sm">{d.name}</div>
                <div className="text-xs text-muted-foreground">
                  {d.row_count} صف · {new Date(d.created_at as string).toLocaleString("ar-YE")}
                </div>
              </button>
              <button
                type="button"
                className="p-2 rounded-lg hover:bg-destructive/10 text-destructive"
                onClick={async () => {
                  await delFn({ data: { dataset_id: d.id } });
                  if (activeId === d.id) setActiveId(null);
                  void qc.invalidateQueries({ queryKey: ["onyx-datasets"] });
                }}
                aria-label="حذف"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {rows.isLoading && <div className="text-sm text-muted-foreground">جارٍ تحميل بيانات الملف…</div>}
      {analysis && <OnyxAnalysisDashboard a={analysis} datasetName={activeName} />}

      {/* المطابقة */}
      {activeId && (
        <div className="rounded-2xl border bg-card p-4 space-y-3">
          <h4 className="font-bold flex items-center gap-2"><GitCompareArrows className="w-4 h-4" /> مطابقة المخزون مع البيانات الحية</h4>
          <p className="text-sm text-muted-foreground">
            المطابقة عملية منفصلة: «عرض الفروقات» قراءة فقط، و«تطبيق المطابقة» يحفظ نسخة استرجاع قبل أي تعديل.
          </p>
          <div className="flex gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => doPreview.mutate()}
              disabled={doPreview.isPending}
              className="rounded-lg border px-4 py-2 text-sm font-bold"
            >
              عرض الفروقات
            </button>
            <button
              type="button"
              onClick={() => doApply.mutate()}
              disabled={!preview || doApply.isPending}
              className="rounded-lg bg-amber-500 text-white px-4 py-2 text-sm font-bold disabled:opacity-50"
            >
              تطبيق المطابقة على المخزون الحي
            </button>
          </div>

          {preview && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                <div className="rounded-xl border p-2">مطابق: <b>{preview.matched ?? 0}</b></div>
                <div className="rounded-xl border p-2">مختلف: <b>{preview.modified ?? 0}</b></div>
                <div className="rounded-xl border p-2">غير موجود: <b>{preview.new_records ?? 0}</b></div>
                <div className="rounded-xl border p-2">مكرر/ملتبس: <b>{preview.ambiguous ?? 0}</b></div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-muted-foreground border-b">
                    <th className="text-right py-1 px-2">رقم الصنف</th>
                    <th className="text-right py-1 px-2">الاسم</th>
                    <th className="text-right py-1 px-2">الحي</th>
                    <th className="text-right py-1 px-2">الملف</th>
                    <th className="text-right py-1 px-2">الفرق</th>
                  </tr></thead>
                  <tbody>
                    {(preview.diff_items ?? []).slice(0, 50).map((it, i) => (
                      <tr key={i} className="border-b last:border-0">
                        <td className="py-1 px-2">{it.sku}</td>
                        <td className="py-1 px-2">{it.name}</td>
                        <td className="py-1 px-2">{it.live_qty}</td>
                        <td className="py-1 px-2">{it.file_qty}</td>
                        <td className={`py-1 px-2 font-bold ${it.diff < 0 ? "text-destructive" : "text-emerald-600"}`}>{it.diff}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* سجل عمليات المطابقة */}
      <div className="rounded-2xl border bg-card p-4">
        <h4 className="font-bold text-sm mb-2">سجل عمليات المطابقة</h4>
        {!runs.data?.length && <div className="text-sm text-muted-foreground">لا توجد عمليات بعد</div>}
        <div className="space-y-1 text-sm">
          {runs.data?.map((r) => (
            <div key={r.id} className="flex justify-between border-b last:border-0 py-1">
              <span>{r.mode === "apply" ? "تطبيق" : "معاينة"}</span>
              <span className="text-muted-foreground">{new Date(r.created_at as string).toLocaleString("ar-YE")}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
