/**
 * خدمة الاستيراد الموحّدة (Unified Import Service) — المرحلة السابعة (بنود 2،3،5،8)
 * ---------------------------------------------------------------------------------
 * المسار الوحيد المسموح لأي عملية استيراد في النظام:
 *
 *   قراءة الملف → سياسة الأمن → كشف/اختيار القالب → المنطقة المؤقتة (Sandbox)
 *   → تقرير الجودة → التطبيق عبر محرك الاستيراد (Chunk + Retry + Resume)
 *   → سجل تدقيق كامل في `import_jobs` / `import_job_rows`.
 *
 * يُمنع منعًا باتًا وجود منطق استيراد داخل الصفحات: الصفحات تستدعي
 * `parseImportFile` ثم `validateImport` ثم `applyImport` فقط.
 */
import { readAnyFile, type ReaderKind } from "./readers";
import { loadLearnedMappings } from "./mapping-memory";
import { loadCustomSynonyms, matchHeaders, officialLabel, type HeaderMatch } from "./fields";
import { supabase } from "@/integrations/supabase/client";
import { IMPORT_KEYS, runImportJob, type ImportProgress, type ImportControl } from "@/lib/import-upsert";
import { looseMatchKey, normalizeMatchKey } from "./match-key";
import {
  assertWriteAllowed,
  canonicalizeRows,
  enforceTemporalIntegrity,
  pinProfile,
  SsotViolationError,
} from "./ssot";
import { logAudit } from "@/lib/audit";
import { importCustomers } from "@/lib/import-customers.functions";
import {
  DEFAULT_SYSTEM_CONFIG,
  duplicatePolicyFor,
  type DuplicatePolicy,
  type SystemConfig,
} from "@/lib/config/system-config";
import { checkRateLimit, inspectFile, type SecurityIssue } from "./security";
import { sha256File } from "./resumable-upload";
import { evaluateImportGate, type DuplicateAction, type ImportGateResult } from "./import-gate.functions";

// توسعة القاموس المحفوظة محليًا تُحمَّل قبل أي مطابقة أعمدة.
loadCustomSynonyms();
import { runSandbox, type SandboxResult } from "./sandbox";
import { buildAutoTemplate, detectTemplate, templatesRepo, type TemplateDef } from "./templates";

export class ImportPlatformError extends Error {
  readonly code: string;
  readonly issues: SecurityIssue[];
  constructor(code: string, message: string, issues: SecurityIssue[] = []) {
    super(message);
    this.name = "ImportPlatformError";
    this.code = code;
    this.issues = issues;
  }
}

export interface ParsedFile {
  fileName: string;
  size: number;
  sheet: string;
  sheets: string[];
  headers: string[];
  rows: Record<string, unknown>[];
  /** محرك القراءة المستخدم (Excel / CSV / JSON / PDF / OCR) */
  kind: ReaderKind;
  /** ملاحظات القراءة (مثل استخدام التعرّف الضوئي) */
  notes: string[];
  /** بصمة الملف SHA-256 — مفتاح كشف التكرار */
  hash: string | null;
}

/**
 * القراءة الشاملة لأي ملف وارد (Excel · CSV · JSON · PDF · صور بالتعرّف الضوئي)
 * إلى صفوف خام — بدون أي كتابة أو تحقق منطقي.
 */
export async function parseImportFile(
  file: File,
  cfg: SystemConfig = DEFAULT_SYSTEM_CONFIG,
  sheetName?: string,
  opts: { onOcrProgress?: (p: number) => void } = {},
): Promise<ParsedFile> {
  const verdict = inspectFile(file, cfg.import.security);
  if (!verdict.ok) {
    throw new ImportPlatformError("security_rejected", verdict.issues[0].message, verdict.issues);
  }
  const rate = checkRateLimit(cfg.import.security);
  if (rate) throw new ImportPlatformError("rate_limited", rate.message, [rate]);

  const hash = await sha256File(file).catch(() => null);
  const table = await readAnyFile(file, { sheet: sheetName, onOcrProgress: opts.onOcrProgress });
  if (!table.headers.length) {
    throw new ImportPlatformError(
      "empty_file",
      table.notes[0] ?? "تعذّر استخراج أي جدول من هذا الملف.",
    );
  }

  return {
    fileName: verdict.safeName,
    size: file.size,
    sheet: table.sheet,
    sheets: table.sheets,
    headers: table.headers,
    rows: table.rows,
    kind: table.kind,
    notes: table.notes,
    hash,
  };
}

/** الربط المتعلَّم لجدول هدف (يُستخدم قبل التحقق). */
export async function learnedFor(targetTable: string): Promise<Record<string, string>> {
  return loadLearnedMappings(targetTable);
}

export interface MappingPlan {
  template: TemplateDef;
  matches: HeaderMatch[];
  map: Record<string, string>;
  unmatched: string[];
  missingRequired: string[];
  /** الحقول الرسمية المتاحة لهذا القالب مع أسمائها المعتمدة */
  fields: { field: string; label: string; required: boolean }[];
}

/**
 * بناء خطة الربط لعرضها في «شاشة مراجعة الربط» قبل أي استيراد:
 * كل عمود في الملف ← الحقل الرسمي المقترح ← درجة الثقة ← بدائل.
 */
export function buildMappingPlan(
  template: TemplateDef,
  headers: readonly string[],
  learned?: Readonly<Record<string, string>>,
): MappingPlan {
  const allowed = template.columns.map((c) => c.field);
  const extraAliases: Record<string, string[]> = {};
  for (const c of template.columns) extraAliases[c.field] = [c.label, ...(c.aliases ?? [])];
  const { matches, map, unmatched } = matchHeaders(headers, { allowed, extraAliases, learned });
  const used = new Set(Object.values(map));
  return {
    template,
    matches,
    map,
    unmatched,
    missingRequired: template.columns.filter((c) => c.required && !used.has(c.field)).map((c) => c.field),
    fields: template.columns.map((c) => ({
      field: c.field,
      label: officialLabel(c.field) || c.label,
      required: !!c.required,
    })),
  };
}

/** قائمة القوالب الفعّالة (مدمجة + مخزّنة). */
export async function loadTemplates(): Promise<TemplateDef[]> {
  return templatesRepo.effective();
}

export interface ValidateOptions {
  parsed: ParsedFile;
  templates: readonly TemplateDef[];
  config: SystemConfig;
  templateKey?: string;
  policyOverride?: DuplicatePolicy;
  /** ربط معتمد من شاشة المراجعة */
  mapping?: Readonly<Record<string, string>>;
  learned?: Readonly<Record<string, string>>;
}

/** التحقق الكامل في المنطقة المؤقتة — لا كتابة على الإطلاق. */
export function validateImport(opts: ValidateOptions): SandboxResult {
  const { parsed, templates, config, templateKey, policyOverride } = opts;
  const chosen = templateKey
    ? templates.find((t) => t.key === templateKey)
    : detectTemplate(templates, parsed.headers, opts.learned)?.template
      // القوالب اختيارية: عند عدم وجود مطابقة يُبنى قالب تلقائي من الأعمدة.
      ?? buildAutoTemplate(templates, parsed.headers, opts.learned)
      ?? undefined;
  if (!chosen) {
    throw new ImportPlatformError(
      "template_not_found",
      "تعذّر التعرف على أي حقل معروف داخل أعمدة الملف — راجع شاشة ربط الأعمدة واربط الأعمدة يدويًا.",
    );
  }
  const policy =
    policyOverride ?? chosen.duplicatePolicy ?? duplicatePolicyFor(config, chosen.targetTable);

  return runSandbox({
    template: chosen,
    headers: parsed.headers,
    rawRows: parsed.rows,
    policy,
    security: config.import.security,
    qualityMinScore: config.import.qualityMinScore,
    maxRows: config.import.largeFile.maxRows,
    mapping: opts.mapping,
    learned: opts.learned,
  });
}

export interface ApplyOptions {
  sandbox: SandboxResult;
  parsed: ParsedFile;
  config: SystemConfig;
  file?: File | null;
  userId?: string | null;
  source?: string;
  notes?: string;
  dryRun?: boolean;
  /** إجراء التكرار عند اكتشاف نفس الملف: تجاهل / استبدال / دمج / نسخة جديدة */
  duplicateAction?: DuplicateAction;
  /** اعتماد بشري صريح لحالة إيقاف DQS (50–74) */
  humanApproved?: boolean;
  signal?: AbortSignal;
  /** مقبض الإيقاف المؤقت/الاستئناف (يُفحص عند حدود الشرائح). */
  control?: ImportControl;
  /** إعادة محاولة الشرائح الفاشلة فقط. */
  retryOffsets?: number[];
  onProgress?: (p: ImportProgress) => void;
}

export interface ApplyResult {
  jobId: string | null;
  inserted: number;
  updated: number;
  failed: number;
  read: number;
  durationMs: number;
  status: string;
  qualityScore: number;
  /** شرائح فشلت ويمكن إعادة محاولتها وحدها. */
  failedChunkOffsets?: number[];
  /** قرار البوابة الخادمية (DQS + التكرار) */
  gate?: ImportGateResult;
  /** تم تخطي الاستيراد لأن الملف مكرر والإجراء «تجاهل» */
  skipped?: boolean;
}

/**
 * تطبيق الاستيراد عبر المحرك الموحّد مع محرك الملفات الكبيرة:
 * تقسيم إلى دفعات، إعادة محاولة تصاعدية، واستئناف من آخر مؤشر.
 */
export async function applyImport(opts: ApplyOptions): Promise<ApplyResult> {
  const { sandbox, parsed, config, file, userId, source = "data_center", notes, dryRun, signal, control, retryOffsets, onProgress } = opts;
  if (!dryRun && !sandbox.canApply && !(opts.humanApproved && sandbox.dqs.requiresHumanReview && sandbox.blockers.length === 1)) {
    throw new ImportPlatformError("blocked", sandbox.blockers[0] ?? "لا يمكن تطبيق هذا الاستيراد.");
  }

  // ---- بوابة خادمية إلزامية قبل أي كتابة: DQS + كشف تكرار SHA-256 ----------
  let gate: ImportGateResult | undefined;
  if (!dryRun) {
    try {
      gate = await evaluateImportGate({
        data: {
          table: sandbox.template.targetTable,
          fileHash: parsed.hash,
          fileName: parsed.fileName,
          score: sandbox.quality.score,
          humanApproved: !!opts.humanApproved,
          duplicateAction: opts.duplicateAction,
        },
      });
    } catch (e: any) {
      const msg = String(e?.message ?? "import_gate_failed");
      const code = msg.startsWith("DQS_REJECTED")
        ? "dqs_rejected"
        : msg.startsWith("DQS_HOLD")
          ? "dqs_hold"
          : msg.startsWith("DUPLICATE_FILE")
            ? "duplicate_file"
            : "gate_failed";
      throw new ImportPlatformError(code, msg.replace(/^[A-Z_]+:\s*/, ""));
    }
    if (!gate.proceed) {
      await logAudit("import.duplicate_ignored", "import_jobs", gate.duplicate?.jobId, {
        table: sandbox.template.targetTable,
        hash: parsed.hash,
        file: parsed.fileName,
      }).catch(() => undefined);
      return {
        jobId: null, inserted: 0, updated: 0, failed: 0, read: parsed.rows.length,
        durationMs: 0, status: "duplicate_ignored", qualityScore: sandbox.quality.score,
        gate, skipped: true,
      };
    }
  }

  const lf = config.import.largeFile;
  let lastErr: unknown = null;

  // ---- استيراد مركّب للأصناف: التصنيفات ثم الأصناف ثم الأسعار (مسار موحّد واحد)
  const targetTable = sandbox.template.targetTable;
  const isProducts = targetTable === "products";
  let rowsToWrite = sandbox.rows as Record<string, any>[];

  // ---- بوابة SSOT (المرحلة 2): عزل المسارات + المفاتيح القياسية + السلامة الزمنية
  try {
    assertWriteAllowed(targetTable, sandbox.template.erpSource);
  } catch (e) {
    if (e instanceof SsotViolationError) throw new ImportPlatformError(e.code, e.message);
    throw e;
  }
  rowsToWrite = canonicalizeRows(rowsToWrite);
  const temporal = enforceTemporalIntegrity(rowsToWrite);
  const temporalRejected = temporal.rejected.length;
  rowsToWrite = temporal.rows;
  if (!rowsToWrite.length && temporalRejected)
    throw new ImportPlatformError(
      "temporal_violation",
      `كل الصفوف تحمل تواريخ مستقبلية (${temporalRejected} صف) — رُفضت لحماية السلامة الزمنية.`,
    );
  // تثبيت إصدار الـ Profile مع الدفعة لضمان ثبات النتائج التاريخية.
  const pinnedProfile = pinProfile(
    sandbox.template,
    IMPORT_KEYS[targetTable]?.cols ?? [],
  );


  if (isProducts) {
    const names = Array.from(
      new Set(rowsToWrite.map((r) => String(r.category ?? "").trim()).filter(Boolean)),
    );
    if (names.length && !dryRun) {
      await runImportJob({
        client: supabase,
        table: "categories",
        rows: names.map((name) => ({ name })),
        userId: userId ?? null,
        source,
        notes: `تصنيفات مستوردة مع ${parsed.fileName}`,
      });
    }
    const { data: cats } = await supabase.from("categories").select("id,name");
    const catMap = new Map((cats ?? []).map((c: any) => [String(c.name).trim(), c.id]));
    rowsToWrite = rowsToWrite.map((r) => {
      const { category, price_wholesale_wholesale, price_wholesale, price_retail, ...rest } = r;
      const cat = String(category ?? "").trim();
      return { ...rest, ...(cat ? { category_id: catMap.get(cat) ?? null } : {}) };
    });
    // مطابقة مرنة: الصفوف بلا «رقم الصنف» تُربط بصنف قائم عبر الباركود ثم الاسم.
    const needsKey = rowsToWrite.some((r) => !String(r.sku ?? "").trim());
    if (needsKey) {
      const { data: existing } = await supabase
        .from("products")
        .select("sku, barcode, name")
        .is("deleted_at", null);
      const byBarcode = new Map<string, string>();
      const byName = new Map<string, string>();
      for (const p of (existing ?? []) as any[]) {
        if (!p.sku) continue;
        if (p.barcode) byBarcode.set(looseMatchKey(p.barcode), p.sku);
        if (p.name) byName.set(normalizeMatchKey(p.name), p.sku);
      }
      rowsToWrite = rowsToWrite.map((r) => {
        if (String(r.sku ?? "").trim()) return r;
        const viaBarcode = r.barcode ? byBarcode.get(looseMatchKey(r.barcode)) : undefined;
        const viaName = r.name ? byName.get(normalizeMatchKey(r.name)) : undefined;
        const sku = viaBarcode ?? viaName;
        return sku ? { ...r, sku } : r;
      });
    }
  }

  // جدول العملاء مرتبط بحسابات الدخول، فيُكتب عبر مسار خادمي مخصّص
  // (إنشاء حساب للعميل الجديد + تحديث القائم) بدل RPC الاستيراد العام.
  // كلمات المرور المؤقتة للحسابات الجديدة — تُجمع لتسليمها للإدارة بملف واحد.
  const newCredentials: { customer_code: string; phone: string; temp_password: string }[] = [];
  const customerWriter =
    targetTable === "profiles"
      ? async (chunk: any[], baseIndex: number) => {
          const r = await importCustomers({ data: { rows: chunk, baseIndex } });
          if (r.credentials?.length) newCredentials.push(...r.credentials);
          return {
            inserted: r.inserted,
            updated: r.updated,
            failedRows: r.failed.map((f) => ({
              row: f.row,
              reason: f.reason,
              raw: chunk[f.row - baseIndex] ?? {},
            })),
          };
        }
      : undefined;

  for (let attempt = 0; attempt <= lf.retryAttempts; attempt++) {
    try {
      const res = await runImportJob({
        client: supabase,
        table: targetTable,
        rows: rowsToWrite,
        file: file ?? null,
        userId: userId ?? null,
        source,
        notes:
          notes ??
          `مركز البيانات الموحّد — قالب ${sandbox.template.name} v${sandbox.template.version} (${parsed.fileName})`,
        chunkSize: customerWriter ? Math.min(lf.chunkSize, 50) : lf.chunkSize,
        dryRun: !!dryRun,
        signal,
        control,
        retryOffsets,
        onProgress,
        writer: customerWriter,
      });


      // أسعار الفئات الثلاث تُكتب عبر نفس المحرك بعد اعتماد الأصناف.
      if (isProducts && !dryRun) {
        const TIERS: Record<string, string> = {
          price_wholesale_wholesale: "wholesale_wholesale",
          price_wholesale: "wholesale",
          price_retail: "retail",
        };
        const priced = (sandbox.rows as Record<string, any>[]).filter((r) =>
          Object.keys(TIERS).some((k) => r[k] != null && r[k] !== ""),
        );
        if (priced.length) {
          const { data: prods } = await supabase
            .from("products")
            .select("id, sku")
            .not("sku", "is", null);
          const skuToId = new Map((prods ?? []).map((pr: any) => [String(pr.sku), pr.id]));
          const priceRows: Record<string, any>[] = [];
          for (const r of priced) {
            const pid = skuToId.get(String(r.sku ?? "").trim());
            if (!pid) continue;
            for (const [col, tier] of Object.entries(TIERS)) {
              const v = r[col];
              if (v == null || v === "") continue;
              const n = Number(v);
              if (Number.isFinite(n)) priceRows.push({ product_id: pid, tier, price: n });
            }
          }
          if (priceRows.length) {
            await runImportJob({
              client: supabase,
              table: "product_prices",
              rows: priceRows,
              userId: userId ?? null,
              source,
              notes: `أسعار الفئات من ${parsed.fileName}`,
            });
          }
        }
      }

      // منع «النجاح الوهمي»: لا نعلن نجاح الاستيراد إذا لم تُكتب أي سطر فعليًا.
      if (!dryRun && rowsToWrite.length > 0 && res.inserted + res.updated === 0) {
        const { data: firstFail } = await supabase
          .from("import_job_rows")
          .select("reason")
          .eq("job_id", res.jobId ?? "")
          .limit(1)
          .maybeSingle();
        throw new ImportPlatformError(
          "no_rows_written",
          `لم يُكتب أي سجل في قاعدة البيانات (0 إضافة / 0 تحديث) رغم اعتماد ${rowsToWrite.length} صف.` +
            (firstFail?.reason ? ` السبب: ${firstFail.reason}` : ""),
        );
      }


      // تسليم كلمات المرور المؤقتة للحسابات الجديدة كملف واحد للإدارة (مرة واحدة فقط).
      if (!dryRun && newCredentials.length) {
        const { writeSheetFile } = await import("@/lib/platform/sheets");
        await writeSheetFile(
          [
            {
              name: "كلمات المرور المؤقتة",
              aoa: [
                ["رقم العميل", "الهاتف", "كلمة المرور المؤقتة"],
                ...newCredentials.map((c) => [c.customer_code, c.phone, c.temp_password]),
              ],
            },
          ],
          `temp-passwords-${new Date().toISOString().slice(0, 10)}.xlsx`,
        );
      }

      // تقرير الجودة يُخزَّن مع المهمة (بند 9) ويُسجَّل في التدقيق (بند 5).
      if (res.jobId && config.import.qualityReportEnabled) {
        await supabase
          .from("import_jobs")
          .update({
            meta: {
              notes: notes ?? null,
              template: { key: sandbox.template.key, version: sandbox.template.version, erp: sandbox.template.erpSource },
              policy: sandbox.policy,
              quality: sandbox.quality as unknown as any,
              dqs: sandbox.dqs as unknown as any,
              file_hash: parsed.hash,
              duplicate: (gate?.duplicate ?? null) as unknown as any,
              duplicate_action: gate?.duplicateAction ?? null,
              file_version: gate?.version ?? 1,
              unmatched_headers: sandbox.unmatchedHeaders,
              // ثبات النتائج التاريخية: نسخة مجمّدة من الـ Profile وقت التنفيذ.
              pinned_profile: pinnedProfile as unknown as any,
              temporal_rejected: temporalRejected,
            } as unknown as any,
          })
          .eq("id", res.jobId);
      }

      await logAudit(
        dryRun ? "import.validate" : "import.apply",
        "import_jobs",
        res.jobId ?? undefined,
        {
          table: sandbox.template.targetTable,
          template: sandbox.template.key,
          version: sandbox.template.version,
          policy: sandbox.policy,
          rows: sandbox.rows.length,
          rejected: sandbox.rejected.length,
          quality: sandbox.quality.score,
          file: parsed.fileName,
        },
      ).catch(() => undefined);

      return {
        gate,
        jobId: res.jobId,
        inserted: res.inserted,
        updated: res.updated,
        failed: res.failed,
        read: res.read,
        durationMs: res.durationMs,
        status: res.status,
        qualityScore: sandbox.quality.score,
        failedChunkOffsets: res.failedChunkOffsets ?? [],
      };
    } catch (e) {
      lastErr = e;
      if (e instanceof ImportPlatformError) throw e;
      if (signal?.aborted || String((e as Error)?.message).includes("cancelled_by_user")) throw e;
      if (attempt >= lf.retryAttempts) break;
      await new Promise((r) => setTimeout(r, lf.retryBackoffMs * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}
