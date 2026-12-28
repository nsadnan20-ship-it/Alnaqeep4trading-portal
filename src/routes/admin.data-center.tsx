/**
 * مركز البيانات الموحّد — المرحلة السابعة (بنود 2، 3، 4، 5، 6، 7، 9، 10، 12)
 * ---------------------------------------------------------------------------
 * الصفحة **لا تحتوي أي منطق استيراد أو تصدير**؛ كل شيء يمر عبر
 * `@/lib/platform`. مهمتها العرض والتحكم فقط.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { MappingReview } from "@/components/import/MappingReview";
import { ImportPreviewTable } from "@/components/import/ImportPreviewTable";
import { rememberMappings } from "@/lib/platform/mapping-memory";
import {
  Database, Upload, FileSpreadsheet, ShieldCheck, Layers, Gauge, Play, CheckCircle2,
  AlertTriangle, RefreshCw, Download, Copy, Archive, Ban,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { usePermissions } from "@/hooks/use-permissions";
import { uploadFileResumable } from "@/lib/platform/resumable-upload";
import { DQS_LABELS } from "@/lib/platform/dqs";
import type { DuplicateAction } from "@/lib/platform/import-gate.functions";
import { useSystemConfig, DUPLICATE_POLICY_LABELS, duplicatePolicyFor, type DuplicatePolicy } from "@/lib/config/system-config";
import {
  parseImportFile, validateImport, applyImport, loadTemplates, buildMappingPlan, learnedFor,
  detectTemplate,
  buildAutoTemplate,
  buildImportPreview,
  type ImportPreview,
  type MappingPlan,
  templatesRepo, TEMPLATE_STATUS_LABELS, BUILTIN_TEMPLATES,
  type ParsedFile, type SandboxResult, type TemplateDef,
} from "@/lib/platform";

import { runUnifiedExport } from "@/lib/platform/export.service";
import { formatInt, formatDateTime } from "@/lib/format";
import { userMessage } from "@/lib/errors/app-error";
import { useDirtyGuard } from "@/lib/ux/exit-guard";
import { JobProgressBar } from "@/components/import/JobProgressBar";
import { createImportControl, type ImportPhase, type ImportProgress } from "@/lib/import-upsert";

export const Route = createFileRoute("/admin/data-center")({
  head: () => ({
    meta: [
      { title: "مستشار التقارير والبيانات | بوابة العامري" },
      { name: "description", content: "مركز موحّد لاستيراد وتصدير بيانات بوابة العامري مع القوالب وسياسات التكرار وتقارير الجودة." },
      { property: "og:title", content: "مستشار التقارير والبيانات" },
      { property: "og:description", content: "استيراد وتصدير موحّد مع قوالب مُصدَّرة وتحقق آمن وتقارير جودة." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGuard permission="datacenter.view">
      <DataCenter />
    </PermissionGuard>
  ),
});

type Tab = "import" | "templates" | "policies" | "jobs";

function DataCenter() {
  const [tab, setTab] = useState<Tab>("import");
  const tabs: Array<{ id: Tab; label: string; icon: typeof Database }> = [
    { id: "import", label: "الاستيراد الموحّد", icon: Upload },
    { id: "templates", label: "مركز القوالب", icon: Layers },
    { id: "policies", label: "السياسات والأمن", icon: ShieldCheck },
    { id: "jobs", label: "السجل والجودة", icon: Gauge },
  ];

  return (
    <div className="space-y-4" dir="rtl">
      <header className="rounded-2xl bg-hero-gradient text-primary-foreground p-5 shadow-soft">
        <h1 className="text-xl font-extrabold flex items-center gap-2">
          <Database className="w-5 h-5" /> مستشار التقارير والبيانات
        </h1>
        <p className="text-sm opacity-90 mt-1">
          كل عمليات الاستيراد والتصدير في النظام تمر من هنا: قوالب بإصدارات، تحقق في منطقة مؤقتة،
          سياسات تكرار، سياسة أمن ملفات، وتقرير جودة بعد كل عملية.
        </p>
      </header>

      <nav className="flex gap-1 overflow-x-auto border-b">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`shrink-0 h-11 px-4 font-bold text-sm border-b-2 -mb-px flex items-center gap-1.5 transition ${
              tab === id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </nav>

      {tab === "import" && <ImportTab />}
      {tab === "templates" && <TemplatesTab />}
      {tab === "policies" && <PoliciesTab />}
      {tab === "jobs" && <JobsTab />}
    </div>
  );
}

/* ─────────────────────────── الاستيراد الموحّد ─────────────────────────── */

function ImportTab() {
  const { config } = useSystemConfig();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParsedFile | null>(null);
  const [templateKey, setTemplateKey] = useState<string>("");
  const [policy, setPolicy] = useState<DuplicatePolicy | "">("");
  const [sandbox, setSandbox] = useState<SandboxResult | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [plan, setPlan] = useState<MappingPlan | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [learned, setLearned] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [phase, setPhase] = useState<ImportPhase>("read");
  const [paused, setPaused] = useState(false);
  const [failedOffsets, setFailedOffsets] = useState<number[]>([]);
  const controlRef = useRef<ReturnType<typeof createImportControl> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [dupAction, setDupAction] = useState<DuplicateAction>("new_version");
  const [humanApproved, setHumanApproved] = useState(false);
  const [upload, setUpload] = useState<string>("");

  const { data: templates = [] } = useQuery({
    queryKey: ["platform", "templates", "effective"],
    queryFn: loadTemplates,
    staleTime: 60_000,
  });

  useDirtyGuard("data-center-import", !!sandbox && !busy, "ملف استيراد تم التحقق منه ولم يُطبَّق بعد");

  const reset = () => {
    setFile(null); setParsed(null); setSandbox(null); setPreview(null); setPlan(null); setMapping({}); setProgress(null); setPaused(false); setFailedOffsets([]); setPhase("read");
    if (fileRef.current) fileRef.current.value = "";
  };

  const onPick = async (f: File) => {
    setBusy(true);
    setPhase("read");
    try {
      const p = await parseImportFile(f, config);
      setPhase("detect");
      // رفع قابل للاستئناف بأجزاء مؤكدة + تحقق SHA-256 بعد الاكتمال.
      try {
        const up = await uploadFileResumable(f, {
          fileHash: p.hash ?? undefined,
          onProgress: ({ done, total }) => setUpload(`رفع ${done}/${total}`),
        });
        setUpload(
          up.skippedChunks
            ? `تم الاستئناف — ${up.skippedChunks} جزء مؤكد سابقًا، وتحقق البصمة ✔`
            : `اكتمل الرفع (${up.totalChunks} جزء) وتحقق البصمة ✔`,
        );
      } catch (e) {
        setUpload("تعذّر الرفع القابل للاستئناف — سيُعالج الملف محليًا.");
      }
      setFile(f); setParsed(p); setSandbox(null); setPreview(null); setPlan(null); setMapping({});
      const t = (templateKey ? templates.find((x) => x.key === templateKey) : undefined)
        ?? detectTemplate(templates, p.headers)?.template
        ?? buildAutoTemplate(templates, p.headers) ?? undefined;
      if (t) {
        setPhase("map");
        const lm = await learnedFor(t.targetTable);
        setLearned(lm);
        const mp = buildMappingPlan(t, p.headers, lm);
        setPlan(mp); setMapping(mp.map); setTemplateKey(t.key);
      }
      p.notes.forEach((n) => toast.warning(n));
      toast.success(`تم قراءة ${formatInt(p.rows.length)} صف (${p.kind.toUpperCase()}) من ${p.sheet}`);
    } catch (e) {
      toast.error(userMessage(e));
      reset();
    } finally { setBusy(false); }
  };

  const validate = async () => {
    if (!parsed) return;
    setBusy(true);
    setPhase("validate");
    try {
      const res = validateImport({
        parsed, templates, config,
        templateKey: templateKey || undefined,
        policyOverride: (policy || undefined) as DuplicatePolicy | undefined,
        mapping: plan ? mapping : undefined,
        learned,
      });
      setSandbox(res);
      setTemplateKey(res.template.key);
      if (plan) void rememberMappings(res.template.targetTable, mapping);
      setPhase("merge");
      const pv = await buildImportPreview(res);
      setPreview(pv);
      toast.success(
        `تم التحقق — ${formatInt(pv.inserts)} جديد · ${formatInt(pv.updates)} تحديث · جودة ${res.quality.score}%`,
      );
    } catch (e) {
      toast.error(userMessage(e));
    } finally { setBusy(false); }
  };

  const apply = async (dryRun: boolean, retryOffsets?: number[]) => {
    if (!sandbox || !parsed) return;
    setBusy(true);
    setPhase("write");
    setPaused(false);
    const handle = createImportControl();
    controlRef.current = handle;
    const abort = new AbortController();
    abortRef.current = abort;
    try {
      const { data: u } = await supabase.auth.getUser();
      const res = await applyImport({
        sandbox, parsed, config, file, dryRun,
        duplicateAction: dupAction,
        humanApproved,
        userId: u.user?.id ?? null,
        control: handle.control,
        signal: abort.signal,
        retryOffsets,
        onProgress: (p) => { setProgress(p); setPaused(!!p.paused); },
      });
      setFailedOffsets(res.failedChunkOffsets ?? []);
      if (res.skipped) {
        toast.warning("ملف مكرر — تم تجاهله حسب الإجراء المحدد.");
        setBusy(false); setProgress(null);
        return;
      }
      toast.success(
        dryRun
          ? `تشغيل تجريبي: ${formatInt(sandbox.rows.length)} صف جاهز للكتابة`
          : `تم الاستيراد — إضافة ${formatInt(res.inserted)} وتحديث ${formatInt(res.updated)}`,
      );
      setPhase("finalize");
      if (!dryRun && !(res.failedChunkOffsets ?? []).length) {
        // الاستيراد يكتب في نفس جداول النظام — نُحدّث كل الشاشات فورًا.
        await qc.invalidateQueries();
        reset();
      }
    } catch (e) {
      toast.error(userMessage(e));
    } finally {
      setBusy(false);
      setPaused(false);
      controlRef.current = null;
      abortRef.current = null;
    }
  };

  const downloadTemplateFile = async (t: TemplateDef) => {
    await runUnifiedExport({
      format: "excel",
      rows: [Object.fromEntries(t.columns.map((c) => [c.field, ""]))],
      columns: t.columns.map((c) => ({ key: c.field, header: c.label })),
      meta: { reportId: `template.${t.key}`, title: t.name, source: "قوالب النظام" },
      config,
    });
  };

  const effective = templateKey
    ? templates.find((t) => t.key === templateKey)
    : undefined;

  return (
    <div className="grid lg:grid-cols-3 gap-4">
      <section className="lg:col-span-1 space-y-3">
        <Card title="1) الملف" icon={<Upload className="w-4 h-4" />}>
          <input
            ref={fileRef} type="file"
            accept={config.import.security.allowedExtensions.map((e) => "." + e).join(",")}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void onPick(f); }}
            className="w-full text-sm file:ml-3 file:h-9 file:px-3 file:rounded-lg file:border-0 file:bg-primary file:text-primary-foreground file:font-bold"
          />
          <p className="text-[11px] text-muted-foreground mt-2">
            المسموح: {config.import.security.allowedExtensions.join("، ")} — حتى {config.import.security.maxFileSizeMb}MB.
            يُفحص الملف أمنيًا (الامتداد، النوع، الحجم، المسار، حقن الصيغ) قبل أي قراءة منطقية.
          </p>
          {parsed && (
            <div className="mt-3 text-sm space-y-1">
              <Line k="الملف" v={parsed.fileName} />
              <Line k="الورقة" v={parsed.sheet} />
              <Line k="الصفوف" v={formatInt(parsed.rows.length)} />
              <Line k="الأعمدة" v={formatInt(parsed.headers.length)} />
              <Line k="بصمة الملف" v={(parsed.hash ?? "—").slice(0, 16)} />
              {upload && <p className="text-[11px] text-muted-foreground">{upload}</p>}
            </div>
          )}
        </Card>

        <Card title="2) القالب والسياسة" icon={<Layers className="w-4 h-4" />}>
          <label className="text-xs font-bold">القالب</label>
          <select
            value={templateKey} onChange={(e) => { setTemplateKey(e.target.value); setSandbox(null); }}
            className="mt-1 w-full h-10 rounded-lg border bg-background px-2 text-sm"
          >
            <option value="">كشف تلقائي حسب الأعمدة</option>
            {templates.filter((t) => t.kind === "import").map((t) => (
              <option key={t.key} value={t.key}>
                {t.name}
              </option>
            ))}
          </select>

          <label className="text-xs font-bold mt-3 block">سياسة التكرار</label>
          <select
            value={policy} onChange={(e) => { setPolicy(e.target.value as DuplicatePolicy); setSandbox(null); }}
            className="mt-1 w-full h-10 rounded-lg border bg-background px-2 text-sm"
          >
            <option value="">
              افتراضي الوحدة ({DUPLICATE_POLICY_LABELS[effective ? duplicatePolicyFor(config, effective.targetTable) : config.import.defaultDuplicatePolicy]})
            </option>
            {(Object.keys(DUPLICATE_POLICY_LABELS) as DuplicatePolicy[]).map((p) => (
              <option key={p} value={p}>{DUPLICATE_POLICY_LABELS[p]}</option>
            ))}
          </select>

          <label className="text-xs font-bold mt-3 block">عند اكتشاف ملف مكرر (SHA-256)</label>
          <select
            value={dupAction} onChange={(e) => setDupAction(e.target.value as DuplicateAction)}
            className="mt-1 w-full h-10 rounded-lg border bg-background px-2 text-sm"
          >
            <option value="ignore">تجاهل</option>
            <option value="replace">استبدال</option>
            <option value="merge">دمج</option>
            <option value="new_version">نسخة جديدة</option>
          </select>

          {sandbox?.dqs.requiresHumanReview && (
            <label className="mt-3 flex items-center gap-2 text-xs font-bold">
              <input type="checkbox" checked={humanApproved} onChange={(e) => setHumanApproved(e.target.checked)} />
              اعتماد بشري صريح ({DQS_LABELS[sandbox.dqs.decision]} — {sandbox.dqs.score}%)
            </label>
          )}

          {effective && (
            <button
              onClick={() => void downloadTemplateFile(effective)}
              className="mt-3 h-9 w-full rounded-lg border font-bold text-sm flex items-center justify-center gap-1 hover:bg-muted"
            >
              <Download className="w-4 h-4" /> تنزيل ملف القالب
            </button>
          )}

          <button
            disabled={!parsed || busy}
            onClick={() => void validate()}
            className="mt-3 h-10 w-full rounded-lg bg-secondary text-secondary-foreground font-bold text-sm disabled:opacity-50 flex items-center justify-center gap-1"
          >
            <ShieldCheck className="w-4 h-4" /> تحقق في المنطقة المؤقتة
          </button>
        </Card>
      </section>

      <section className="lg:col-span-2 space-y-3">
        {plan && !sandbox && (
          <Card title="مراجعة ربط الأعمدة" icon={<Layers className="w-4 h-4" />}>
            <MappingReview
              plan={plan}
              value={mapping}
              onChange={setMapping}
              sampleRow={parsed?.rows[0]}
            />
          </Card>
        )}

        {!sandbox && !plan && (
          <div className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground text-sm">
            اختر ملفًا ثم نفّذ التحقق. لا تُكتب أي بيانات قبل اجتياز المنطقة المؤقتة.
          </div>
        )}

        {sandbox && (
          <>
            <Card title="تقرير جودة البيانات" icon={<Gauge className="w-4 h-4" />}>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <Stat label="درجة الجودة" value={`${sandbox.quality.score}%`} tone={sandbox.quality.score >= 80 ? "ok" : sandbox.quality.score >= 50 ? "warn" : "bad"} />
                <Stat label="صفوف صالحة" value={formatInt(sandbox.rows.length)} tone="ok" />
                <Stat label="مرفوضة" value={formatInt(sandbox.rejected.length)} tone={sandbox.rejected.length ? "warn" : "ok"} />
                <Stat label="مكررة" value={formatInt(sandbox.duplicates)} tone={sandbox.duplicates ? "warn" : "ok"} />
              </div>
              {sandbox.quality.notes.length > 0 && (
                <ul className="mt-3 text-[13px] text-muted-foreground list-disc pr-5 space-y-0.5">
                  {sandbox.quality.notes.map((n) => <li key={n}>{n}</li>)}
                </ul>
              )}
              {sandbox.unmatchedHeaders.length > 0 && (
                <p className="mt-2 text-[12px] text-muted-foreground">
                  أعمدة غير مطابقة (تُتجاهل): {sandbox.unmatchedHeaders.join("، ")}
                </p>
              )}
              {sandbox.blockers.length > 0 && (
                <div className="mt-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                  <div className="font-bold flex items-center gap-1"><AlertTriangle className="w-4 h-4" /> موانع التطبيق</div>
                  <ul className="mt-1 list-disc pr-5">{sandbox.blockers.map((b) => <li key={b}>{b}</li>)}</ul>
                </div>
              )}
            </Card>

            <Card title="المعاينة والاعتماد — البيانات الفعلية" icon={<FileSpreadsheet className="w-4 h-4" />}>
              {preview ? (
                <ImportPreviewTable preview={preview} />
              ) : (
                <p className="text-xs text-muted-foreground">جارٍ تجهيز المعاينة…</p>
              )}
              <div className="flex flex-wrap gap-2 mt-3">
                <button
                  disabled={busy}
                  onClick={() => void apply(true)}
                  className="h-10 px-4 rounded-lg border font-bold text-sm flex items-center gap-1 disabled:opacity-50"
                >
                  <Play className="w-4 h-4" /> تشغيل تجريبي
                </button>
                <button
                  disabled={busy || !sandbox.canApply}
                  onClick={() => void apply(false)}
                  className="h-10 px-4 rounded-lg bg-primary text-primary-foreground font-bold text-sm flex items-center gap-1 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" /> اعتماد الاستيراد
                </button>
                <button onClick={reset} className="h-10 px-3 rounded-lg border text-sm font-bold">إلغاء</button>
              </div>

              {(busy || progress) && (
                <div className="mt-3">
                  <JobProgressBar
                    progress={progress}
                    phase={phase}
                    paused={paused}
                    onPause={() => { controlRef.current?.pause(); setPaused(true); }}
                    onResume={() => { controlRef.current?.resume(); setPaused(false); }}
                    onCancel={() => abortRef.current?.abort()}
                    onRetryFailed={
                      failedOffsets.length
                        ? () => void apply(false, failedOffsets)
                        : undefined
                    }
                  />
                </div>
              )}
              {!busy && failedOffsets.length > 0 && (
                <button
                  onClick={() => void apply(false, failedOffsets)}
                  className="mt-2 h-9 px-3 rounded-lg border text-sm font-bold flex items-center gap-1"
                >
                  <RefreshCw className="w-4 h-4" /> إعادة محاولة الشرائح الفاشلة ({failedOffsets.length})
                </button>
              )}
            </Card>


            {sandbox.rejected.length > 0 && (
              <Card title={`الصفوف المرفوضة (${formatInt(sandbox.rejected.length)})`} icon={<AlertTriangle className="w-4 h-4" />}>
                <div className="max-h-52 overflow-auto text-[12px] space-y-1">
                  {sandbox.rejected.slice(0, 50).map((r) => (
                    <div key={r.row} className="border rounded-lg p-2">
                      <b>صف {r.row + 1}</b> — {r.reason}
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </>
        )}
      </section>
    </div>
  );
}

/* ─────────────────────────── مركز القوالب ─────────────────────────── */

function TemplatesTab() {
  const { can } = usePermissions();
  const canManage = can("templates.manage");
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ["platform", "templates", "all"], queryFn: loadTemplates });
  const stored = useQuery({ queryKey: ["platform", "templates", "stored"], queryFn: () => templatesRepo.list() });

  const clone = async (t: TemplateDef) => {
    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      await templatesRepo.createVersion(
        { ...t, status: "draft", changelog: `نسخة جديدة من ${t.name} v${t.version}` },
        u.user?.id ?? null,
      );
      toast.success("تم إنشاء إصدار جديد كمسودة");
      await q.refetch(); await stored.refetch();
    } catch (e) { toast.error(userMessage(e)); } finally { setBusy(false); }
  };

  const setStatus = async (t: TemplateDef, status: "active" | "disabled" | "archived") => {
    if (!t.id) return toast.error("القوالب المدمجة لا تُعدَّل — أنشئ إصدارًا جديدًا أولًا");
    setBusy(true);
    try {
      await templatesRepo.setStatus(t.id, status);
      toast.success("تم تحديث حالة القالب");
      await q.refetch(); await stored.refetch();
    } catch (e) { toast.error(userMessage(e)); } finally { setBusy(false); }
  };

  const all = useMemo(() => {
    const list = [...(q.data ?? [])];
    for (const s of stored.data ?? []) if (!list.some((x) => x.id === s.id)) list.push(s);
    return list.sort((a, b) => a.key.localeCompare(b.key) || b.version - a.version);
  }, [q.data, stored.data]);

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        القوالب المدمجة تعكس قوالب Onyx الحالية ولا تُحذف. لإجراء أي تعديل أنشئ إصدارًا جديدًا (Versioning)
        ثم فعّله؛ الإصدار المفعّل الأحدث هو المستخدم في الاستيراد.
      </p>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
        {all.map((t) => (
          <div key={`${t.key}-${t.version}-${t.id ?? "builtin"}`} className="rounded-2xl border bg-card p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-extrabold text-sm truncate">{t.name}</h3>
                <p className="text-[11px] text-muted-foreground">{t.key} — v{t.version}</p>
              </div>
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${t.status === "active" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                {TEMPLATE_STATUS_LABELS[t.status]}
              </span>
            </div>
            <div className="mt-2 text-[12px] text-muted-foreground space-y-0.5">
              <Line k="الجدول" v={t.targetTable} />
              <Line k="الأعمدة" v={formatInt(t.columns.length)} />
              {t.builtIn && <Line k="النوع" v="مدمج (للقراءة)" />}
            </div>
            {canManage && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button disabled={busy} onClick={() => void clone(t)} className="h-8 px-2.5 rounded-lg border text-[12px] font-bold flex items-center gap-1">
                  <Copy className="w-3.5 h-3.5" /> إصدار جديد
                </button>
                {t.id && t.status !== "active" && (
                  <button disabled={busy} onClick={() => void setStatus(t, "active")} className="h-8 px-2.5 rounded-lg bg-primary text-primary-foreground text-[12px] font-bold">تفعيل</button>
                )}
                {t.id && t.status === "active" && (
                  <button disabled={busy} onClick={() => void setStatus(t, "disabled")} className="h-8 px-2.5 rounded-lg border text-[12px] font-bold flex items-center gap-1">
                    <Ban className="w-3.5 h-3.5" /> تعطيل
                  </button>
                )}
                {t.id && (
                  <button disabled={busy} onClick={() => void setStatus(t, "archived")} className="h-8 px-2.5 rounded-lg border text-[12px] font-bold flex items-center gap-1">
                    <Archive className="w-3.5 h-3.5" /> أرشفة
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="text-[12px] text-muted-foreground">
        القوالب المدمجة: {BUILTIN_TEMPLATES.length} — جاهزة للتوسّع لأنظمة SAP وOracle وOdoo عبر حقل مصدر النظام.
      </p>
    </div>
  );
}

/* ─────────────────────────── السياسات والأمن ─────────────────────────── */

function PoliciesTab() {
  const { config, save } = useSystemConfig();
  const { can } = usePermissions();
  const canManage = can("import.policy.manage");
  const [busy, setBusy] = useState(false);
  const tables = Object.keys(config.import.duplicatePolicyByModule).sort();

  const update = async (patch: Record<string, unknown>) => {
    setBusy(true);
    try { await save(patch); toast.success("تم حفظ الإعداد"); }
    catch (e) { toast.error(userMessage(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Card title="سياسات التكرار لكل وحدة" icon={<Layers className="w-4 h-4" />}>
        <div className="space-y-2">
          {tables.map((t) => (
            <div key={t} className="flex items-center gap-2">
              <span className="text-[13px] flex-1 truncate">{t}</span>
              <select
                disabled={!canManage || busy}
                value={config.import.duplicatePolicyByModule[t]}
                onChange={(e) => void update({ import: { duplicatePolicyByModule: { [t]: e.target.value } } })}
                className="h-9 rounded-lg border bg-background px-2 text-[13px]"
              >
                {(Object.keys(DUPLICATE_POLICY_LABELS) as DuplicatePolicy[]).map((p) => (
                  <option key={p} value={p}>{DUPLICATE_POLICY_LABELS[p]}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </Card>

      <Card title="سياسة أمن الملفات" icon={<ShieldCheck className="w-4 h-4" />}>
        <div className="space-y-2 text-[13px]">
          <NumberRow label="أقصى حجم ملف (MB)" value={config.import.security.maxFileSizeMb} disabled={!canManage || busy}
            onSave={(v) => void update({ import: { security: { maxFileSizeMb: v } } })} />
          <NumberRow label="عدد العمليات لكل نافذة" value={config.import.security.rateLimitPerWindow} disabled={!canManage || busy}
            onSave={(v) => void update({ import: { security: { rateLimitPerWindow: v } } })} />
          <NumberRow label="نافذة حد المعدل (دقيقة)" value={config.import.security.rateLimitWindowMinutes} disabled={!canManage || busy}
            onSave={(v) => void update({ import: { security: { rateLimitWindowMinutes: v } } })} />
          <NumberRow label="حجم الدفعة (Chunk)" value={config.import.largeFile.chunkSize} disabled={!canManage || busy}
            onSave={(v) => void update({ import: { largeFile: { chunkSize: v } } })} />
          <NumberRow label="محاولات إعادة المحاولة" value={config.import.largeFile.retryAttempts} disabled={!canManage || busy}
            onSave={(v) => void update({ import: { largeFile: { retryAttempts: v } } })} />
          <NumberRow label="أقصى عدد صفوف للملف" value={config.import.largeFile.maxRows} disabled={!canManage || busy}
            onSave={(v) => void update({ import: { largeFile: { maxRows: v } } })} />
          <NumberRow label="أدنى درجة جودة مقبولة" value={config.import.qualityMinScore} disabled={!canManage || busy}
            onSave={(v) => void update({ import: { qualityMinScore: v } })} />
          <ToggleRow label="منع حقن الصيغ (Formula/CSV Injection)" value={config.import.security.blockFormulaInjection} disabled={!canManage || busy}
            onChange={(v) => void update({ import: { security: { blockFormulaInjection: v } } })} />
          <ToggleRow label="منع مسارات الملفات الملتوية" value={config.import.security.blockPathTraversal} disabled={!canManage || busy}
            onChange={(v) => void update({ import: { security: { blockPathTraversal: v } } })} />
          <ToggleRow label="تفعيل المنطقة المؤقتة قبل الحفظ" value={config.import.sandboxEnabled} disabled={!canManage || busy}
            onChange={(v) => void update({ import: { sandboxEnabled: v } })} />
          <ToggleRow label="تقرير جودة بعد كل استيراد" value={config.import.qualityReportEnabled} disabled={!canManage || busy}
            onChange={(v) => void update({ import: { qualityReportEnabled: v } })} />
        </div>
      </Card>
    </div>
  );
}

/* ─────────────────────────── السجل والجودة ─────────────────────────── */

function JobsTab() {
  const { config } = useSystemConfig();
  const q = useQuery({
    queryKey: ["platform", "import-jobs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("import_jobs")
        .select("id,table_name,file_name,status,mode,source,rows_read,rows_inserted,rows_updated,rows_failed,duration_ms,created_at,meta")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });

  const rows = (q.data ?? []) as Array<Record<string, any>>;

  const exportLog = async () => {
    await runUnifiedExport({
      format: "excel",
      rows: rows as Array<Record<string, unknown>>,
      columns: [
        { key: "created_at", header: "التاريخ", kind: "datetime" },
        { key: "table_name", header: "الجدول" },
        { key: "file_name", header: "الملف" },
        { key: "source", header: "المصدر" },
        { key: "status", header: "الحالة" },
        { key: "rows_read", header: "مقروء", kind: "int" },
        { key: "rows_inserted", header: "مضاف", kind: "int" },
        { key: "rows_updated", header: "محدّث", kind: "int" },
        { key: "rows_failed", header: "فاشل", kind: "int" },
      ],
      meta: { reportId: "import.audit", title: "سجل تدقيق الاستيراد", source: "import_jobs", sensitive: false },
      config,
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-extrabold text-sm">سجل تدقيق الاستيراد (آخر 100 عملية)</h2>
        <div className="flex gap-2">
          <button onClick={() => void q.refetch()} className="h-9 px-3 rounded-lg border text-sm font-bold flex items-center gap-1">
            <RefreshCw className="w-4 h-4" /> تحديث
          </button>
          <button onClick={() => void exportLog()} className="h-9 px-3 rounded-lg bg-primary text-primary-foreground text-sm font-bold flex items-center gap-1">
            <Download className="w-4 h-4" /> تصدير
          </button>
        </div>
      </div>
      <div className="overflow-auto rounded-2xl border bg-card">
        <table className="w-full text-[12px]">
          <thead className="bg-muted">
            <tr>
              {["التاريخ", "الجدول", "الملف", "المصدر", "الوضع", "الحالة", "مقروء", "مضاف", "محدّث", "فاشل", "الجودة"].map((h) => (
                <th key={h} className="p-2 text-right font-bold whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="p-2 whitespace-nowrap">{formatDateTime(r.created_at)}</td>
                <td className="p-2">{r.table_name}</td>
                <td className="p-2 max-w-40 truncate">{r.file_name ?? "—"}</td>
                <td className="p-2">{r.source}</td>
                <td className="p-2">{r.mode}</td>
                <td className="p-2">{r.status}</td>
                <td className="p-2">{formatInt(r.rows_read)}</td>
                <td className="p-2">{formatInt(r.rows_inserted)}</td>
                <td className="p-2">{formatInt(r.rows_updated)}</td>
                <td className="p-2">{formatInt(r.rows_failed)}</td>
                <td className="p-2 font-bold">{r.meta?.quality?.score != null ? `${r.meta.quality.score}%` : "—"}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={11} className="p-6 text-center text-muted-foreground">لا توجد عمليات بعد</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─────────────────────────── عناصر مشتركة ─────────────────────────── */

function Card({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border bg-card p-4">
      <h3 className="font-extrabold text-sm flex items-center gap-1.5 mb-3">{icon} {title}</h3>
      {children}
    </div>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-2"><span className="text-muted-foreground">{k}</span><b className="truncate">{v}</b></div>;
}

function Stat({ label, value, tone }: { label: string; value: string; tone: "ok" | "warn" | "bad" }) {
  const cls = tone === "ok" ? "bg-primary/10 text-primary" : tone === "warn" ? "bg-gold/20 text-foreground" : "bg-destructive/10 text-destructive";
  return (
    <div className={`rounded-xl p-3 ${cls}`}>
      <div className="text-[11px] opacity-80">{label}</div>
      <div className="text-lg font-extrabold">{value}</div>
    </div>
  );
}

function NumberRow({ label, value, onSave, disabled }: { label: string; value: number; onSave: (v: number) => void; disabled?: boolean }) {
  const [v, setV] = useState(String(value));
  return (
    <div className="flex items-center gap-2">
      <span className="flex-1">{label}</span>
      <input
        type="number" value={v} disabled={disabled}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => { const n = Number(v); if (Number.isFinite(n) && n !== value) onSave(n); }}
        className="w-28 h-9 rounded-lg border bg-background px-2 text-left"
      />
    </div>
  );
}

function ToggleRow({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer">
      <input type="checkbox" checked={value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="w-4 h-4 accent-[hsl(var(--primary))]" />
      <span className="flex-1">{label}</span>
    </label>
  );
}
