// =============================================================================
// UNIFIED IMPORT ENGINE — Production-Ready v2
// -----------------------------------------------------------------------------
// This module is the SINGLE SOURCE OF TRUTH for every bulk insert/update in the
// system. All screens (admin, AI dashboard, Onyx API, future features) MUST
// route bulk writes through `runImportJob(...)`. Direct calls to
// `supabase.from(<table>).insert([...])` or `.upsert([...], ...)` for import
// scenarios are forbidden — the engine guarantees:
//   1. Upsert by unique key (see IMPORT_KEYS): update existing, insert new.
//   2. Partial update — columns absent from the file are preserved (COALESCE
//      in the server-side RPC `import_upsert_chunk`).
//   3. Idempotent: re-importing the same file yields ZERO duplicates.
//   4. In-file de-duplication (last-write-wins).
//   5. Zod validation per row: invalid rows are recorded, never dropped
//      silently.
//   6. Atomic chunks (each chunk runs inside a Postgres transaction via RPC).
//   7. Permanent job log (import_jobs + import_job_rows) with counts, duration,
//      status, resume cursor, cancellation.
//   8. Table-level import lock (import_locks) prevents concurrent imports on
//      the same table.
//   9. Resume from last successful chunk.
//  10. Safe cancellation via AbortSignal + DB status polling.
//  11. Optional deleteMissing (guarded by UI double-confirmation).
//  12. Audit trail via import_job_finalize -> audit_logs.
// -----------------------------------------------------------------------------
// Legacy export `upsertBatch(client, table, rows)` is preserved as a thin
// wrapper over runImportJob for backward compatibility.
// =============================================================================

import { z } from "zod";
import { cleanKeyValue, normalizeMatchKey } from "@/lib/platform/match-key";
import { withJobBudget, measure, assertStreamable, MAX_ROWS_IN_MEMORY } from "@/lib/perf/budgets";

// ---------- Unique keys per table (extend here to onboard new tables) ---------

export type ImportKey = {
  cols: string[];
  nullableText?: string[];
  nullableDate?: string[];
};

export const IMPORT_KEYS: Record<string, ImportKey> = {
  ai_products_snapshot: { cols: ["sku"] },
  ai_customers_snapshot: { cols: ["code"] },
  ai_stock_snapshot: { cols: ["sku", "warehouse"], nullableText: ["warehouse"] },
  ai_sales_snapshot: {
    cols: ["sku", "sale_date", "customer_code"],
    nullableText: ["customer_code"],
  },
  ai_purchases_snapshot: {
    cols: ["sku", "purchase_date", "supplier_code"],
    nullableText: ["supplier_code"],
    nullableDate: ["purchase_date"],
  },
  ai_stock_movements_snapshot: {
    cols: ["sku", "movement_date", "movement_type", "reference"],
    nullableText: ["movement_type", "reference"],
    nullableDate: ["movement_date"],
  },
  ai_supplier_obligations_snapshot: {
    cols: ["supplier_code", "invoice_ref"],
    nullableText: ["invoice_ref"],
  },
  ai_customer_receivables_snapshot: {
    cols: ["customer_code", "invoice_ref"],
    nullableText: ["invoice_ref"],
  },
  ai_cashiers_snapshot: {
    cols: ["cashier_code", "movement_date", "reference"],
    nullableText: ["reference"],
    nullableDate: ["movement_date"],
  },
  products: { cols: ["sku"] },
  profiles: { cols: ["customer_code"] },
  categories: { cols: ["name"] },
  product_prices: { cols: ["product_id", "tier"] },

};

const DATE_SENTINEL = "1970-01-01";

/**
 * الأعمدة الصحيحة (INTEGER) في قاعدة البيانات.
 * ملفات أونكس برو قد تحتوي كميات عشرية («34.25») بينما العمود عدد صحيح،
 * فيرفضها Postgres وتفشل الدفعة بالكامل. نقرّبها هنا قبل الكتابة.
 */
const INT_COLUMNS: Record<string, string[]> = {
  products: ["stock", "low_stock_threshold", "stock_baseline"],
};

// ---------- Validation schemas (Zod) — invalid rows are logged, not saved ----

const numericOpt = z.preprocess(
  (v) => (v === "" || v == null ? null : v),
  z.union([z.number(), z.string().transform((s) => Number(s))]).nullable(),
);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}(T.*)?$/, "invalid_date");

/**
 * مفتاح نصي متسامح مع أنواع Excel: الخلايا الرقمية («10001») تصل كأرقام،
 * فتُحوَّل إلى نص بدل رفض الصف بخطأ «Expected string, received number».
 */
const keyText = (msg: string) =>
  z.preprocess(
    (v) => (v == null ? v : typeof v === "string" ? v.trim() : String(v).trim()),
    z.string().min(1, msg),
  );

const SCHEMAS: Record<string, z.ZodTypeAny> = {
  ai_products_snapshot: z.object({ sku: keyText("sku_required") }).passthrough(),
  ai_customers_snapshot: z.object({ code: keyText("code_required") }).passthrough(),
  ai_stock_snapshot: z
    .object({ sku: keyText("sku_required"), quantity: numericOpt.optional() })
    .passthrough(),
  ai_sales_snapshot: z
    .object({ sku: keyText("sku_required"), sale_date: dateStr, quantity: numericOpt.optional(), revenue: numericOpt.optional() })
    .passthrough(),
  ai_purchases_snapshot: z
    .object({ sku: keyText("sku_required") })
    .passthrough(),
  ai_stock_movements_snapshot: z.object({ sku: keyText("sku_required") }).passthrough(),
  ai_supplier_obligations_snapshot: z
    .object({ supplier_code: keyText("supplier_code_required"), amount: numericOpt.optional() })
    .passthrough(),
  ai_customer_receivables_snapshot: z
    .object({ customer_code: keyText("customer_code_required"), amount: numericOpt.optional() })
    .passthrough(),
  ai_cashiers_snapshot: z.object({ cashier_code: keyText("cashier_code_required") }).passthrough(),
  products: z.object({ sku: keyText("sku_required") }).passthrough(),
  profiles: z
    .object({
      customer_code: keyText("customer_code_required"),
      // «توقيف» يصل نصًا (نعم/لا/1/0) ويُحوّل إلى قيمة منطقية
      suspended: z
        .union([z.boolean(), z.string(), z.number()])
        .optional()
        .transform((v) =>
          v === undefined || v === ""
            ? undefined
            : typeof v === "boolean"
              ? v
              : ["1", "نعم", "true", "yes", "y", "موقوف", "متوقف", "معطل", "stopped"].includes(
                  String(v).trim().toLowerCase(),
                ),
        ),
    })
    .passthrough(),
  categories: z.object({ name: keyText("name_required") }).passthrough(),

  product_prices: z
    .object({ product_id: keyText("product_id_required"), tier: keyText("tier_required") })
    .passthrough(),
};

// ---------- Helpers -----------------------------------------------------------

/**
 * تطبيع الصف قبل الاستيراد.
 * قاعدة أساسية: أي خلية فارغة في الملف المستورد لا تحذف أو تستبدل القيمة
 * الموجودة في النظام — تُحوَّل إلى NULL ليقوم COALESCE داخل
 * `import_upsert_chunk` بالاحتفاظ بالقيمة الحالية.
 */
export function normalizeRow<T extends Record<string, any>>(table: string, row: T): T {
  const key = IMPORT_KEYS[table];
  if (!key) return row;
  const out: any = { ...row };

  // 0) تنظيف الأعمدة المفتاحية من المسافات الخفية (TRIM) — أساس المطابقة الدقيقة
  for (const c of key.cols) {
    if (out[c] == null || out[c] === "") continue;
    // الأعمدة المفتاحية نصية دائمًا: نوحّد النوع وننظّف المسافات الخفية
    // والأرقام العربية حتى يطابق المفتاح السجل القائم في قاعدة البيانات.
    out[c] = cleanKeyValue(out[c]);
  }

  // 1) الخلايا الفارغة (غير الأعمدة المفتاحية) → NULL = احتفظ بالقيمة السابقة
  for (const c of Object.keys(out)) {
    if (key.cols.includes(c)) continue;
    const v = out[c];
    if (v === undefined || v === "" || (typeof v === "string" && v.trim() === "")) {
      out[c] = null;
    }
  }

  // 2) الأعمدة المفتاحية القابلة للفراغ تأخذ قيمة بديلة ثابتة
  for (const c of key.nullableText ?? []) {
    if (out[c] == null || out[c] === "") out[c] = "";
  }
  for (const c of key.nullableDate ?? []) {
    if (out[c] == null || out[c] === "") out[c] = DATE_SENTINEL;
  }

  // 3) الأعمدة الصحيحة: تقريب أي قيمة عشرية («34.25» → 34) ومنع القيم غير الرقمية
  //    من إسقاط الدفعة بالكامل بخطأ نوع في Postgres.
  for (const c of INT_COLUMNS[table] ?? []) {
    const v = out[c];
    if (v == null) continue;
    const n = Number(String(v).replace(/[,\s\u066B\u066C]/g, (m) => (m === "\u066B" ? "." : "")));
    out[c] = Number.isFinite(n) ? Math.round(n) : null;
  }
  return out;
}


export function dedupeRows<T extends Record<string, any>>(
  table: string,
  rows: T[],
): { unique: T[]; duplicated: number } {
  const key = IMPORT_KEYS[table];
  if (!key) return { unique: rows, duplicated: 0 };
  const map = new Map<string, T>();
  for (const r of rows) {
    const k = key.cols.map((c) => normalizeMatchKey(r[c])).join("\u0001");
    map.set(k, r);
  }
  return { unique: Array.from(map.values()), duplicated: rows.length - map.size };
}

export function onConflictOf(table: string): string {
  const key = IMPORT_KEYS[table];
  if (!key) throw new Error(`لا يوجد مفتاح استيراد موحّد لجدول ${table}`);
  return key.cols.join(",");
}

async function fileHash(file?: File | null): Promise<string | null> {
  if (!file || typeof crypto === "undefined" || !crypto.subtle) return null;
  try {
    const buf = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

// ---------- Public API --------------------------------------------------------

/** مراحل خط المعالجة كما نصّت عليها المذكرة (تُعرض في شريط التقدم). */
export const IMPORT_PHASES = [
  "read",       // قراءة الملف
  "detect",     // اكتشاف نوع التقرير
  "map",        // توحيد الأعمدة
  "validate",   // التحقق والجودة
  "merge",      // دمج البيانات
  "write",      // الكتابة الذرية
  "finalize",   // صياغة التقرير
] as const;
export type ImportPhase = (typeof IMPORT_PHASES)[number];

export const IMPORT_PHASE_LABEL: Record<ImportPhase, string> = {
  read: "قراءة الملفات",
  detect: "اكتشاف نوع التقرير",
  map: "توحيد الأعمدة",
  validate: "التحقق والجودة",
  merge: "دمج البيانات",
  write: "الكتابة الذرية",
  finalize: "صياغة النتائج",
};

export type ImportProgress = {
  processed: number;
  total: number;
  inserted: number;
  updated: number;
  failed: number;
  etaMs: number | null;
  /** المرحلة الحالية من خط المعالجة. */
  phase?: ImportPhase;
  /** السرعة اللحظية (صف/ثانية). */
  rowsPerSec?: number;
  /** عدد الشرائح التي فشلت كلياً ويمكن إعادة محاولتها. */
  failedChunks?: number;
  /** موقوف مؤقتاً بانتظار المستخدم. */
  paused?: boolean;
};

/**
 * مقبض تحكم بالمهمة: إيقاف مؤقت/استئناف دون إلغاء الاتصال.
 * المحرك يفحصه عند حدود الشرائح فقط، فتبقى كل شريحة ذرية.
 */
export type ImportControl = {
  isPaused: () => boolean;
  waitWhilePaused: () => Promise<void>;
};

export function createImportControl() {
  let paused = false;
  const control: ImportControl = {
    isPaused: () => paused,
    waitWhilePaused: async () => {
      while (paused) await new Promise((r) => setTimeout(r, 200));
    },
  };
  return {
    control,
    pause: () => { paused = true; },
    resume: () => { paused = false; },
    get paused() { return paused; },
  };
}

export type ImportJobResult = {
  jobId: string | null;
  written: number;   // inserted + updated
  inserted: number;
  updated: number;
  deduped: number;
  failed: number;
  read: number;
  durationMs: number;
  status: "completed" | "failed" | "cancelled" | "dry_run";
  /** فهارس بدايات الشرائح التي احتوت صفوفاً فاشلة (لإعادة المحاولة). */
  failedChunkOffsets?: number[];
};

export type RunImportOptions<T extends Record<string, any>> = {
  client: any;                // supabase client (browser or admin)
  table: string;              // must be in IMPORT_KEYS
  rows: T[];
  file?: File | null;
  userId?: string | null;
  source?: string;            // ui | onyx_api | ai_tool
  notes?: string;
  strict?: boolean;           // stop file on first chunk failure
  chunkSize?: number;         // default 500
  dryRun?: boolean;           // validate + preview, no writes
  deleteMissing?: boolean;    // reserved (UI-gated); NOT implemented in RPC
  signal?: AbortSignal;
  control?: ImportControl;
  onProgress?: (p: ImportProgress) => void;
  /** إعادة محاولة الشرائح الفاشلة فقط: فهارس بدايات الشرائح. */
  retryOffsets?: number[];
  skipJobLog?: boolean;       // for the public API endpoint that logs elsewhere
  /** كاتب بديل للدفعات (بدل RPC العام) — يُستخدم لجدول العملاء المرتبط بالمصادقة. */
  writer?: ChunkWriter;
};

/** كاتب دفعات بديل (للجداول التي لا تُكتب عبر RPC العام مثل `profiles`). */
export type ChunkWriter = (
  chunk: any[],
  baseIndex: number,
) => Promise<{ inserted: number; updated: number; failedRows: Array<{ row: number; reason: string; raw: any }> }>;

/**
 * كتابة دفعة فشلت دفعة واحدة عبر التقسيم الثنائي حتى الصف الواحد.
 * الهدف: صف واحد مخالف (نوع بيانات، قيد) لا يُسقط مئات الصفوف السليمة.
 */
async function writeWithIsolation(
  client: any,
  table: string,
  chunk: any[],
  onConflict: string,
  baseIndex: number,
  signal?: AbortSignal,

): Promise<{ inserted: number; updated: number; failedRows: Array<{ row: number; reason: string; raw: any }> }> {
  if (signal?.aborted) throw new Error("cancelled_by_user");
  const { data, error } = await client.rpc("import_upsert_chunk", {
    _table: table,
    _rows: chunk as any,
    _on_conflict: onConflict,
  });
  if (!error) {
    return {
      inserted: Number((data as any)?.inserted ?? 0),
      updated: Number((data as any)?.updated ?? 0),
      failedRows: [],
    };
  }
  if (chunk.length === 1) {
    return {
      inserted: 0,
      updated: 0,
      failedRows: [{ row: baseIndex, reason: (error as any)?.message ?? "row_failed", raw: chunk[0] }],
    };
  }
  const mid = Math.floor(chunk.length / 2);
  const left = await writeWithIsolation(client, table, chunk.slice(0, mid), onConflict, baseIndex, signal);
  const right = await writeWithIsolation(client, table, chunk.slice(mid), onConflict, baseIndex + mid, signal);
  return {
    inserted: left.inserted + right.inserted,
    updated: left.updated + right.updated,
    failedRows: [...left.failedRows, ...right.failedRows],
  };
}

/** Main entrypoint — every bulk import in the system flows through here. */
export async function runImportJob<T extends Record<string, any>>(
  opts: RunImportOptions<T>,
): Promise<ImportJobResult> {
  const {
    client, table, rows, file, userId, source = "ui", notes,
    strict = false, chunkSize = 500, dryRun = false,
    signal, control, retryOffsets, onProgress, skipJobLog = false, writer,
  } = opts;

  const key = IMPORT_KEYS[table];
  if (!key) throw new Error(`لا يوجد مفتاح استيراد موحّد لجدول ${table}`);
  const onConflict = key.cols.join(",");
  const schema = SCHEMAS[table];
  const startedAt = Date.now();

  // ---- 1) Validate & normalize & dedupe (all in memory) ----------------------
  const rejected: Array<{ row: number; reason: string; raw: any }> = [];
  const valid: any[] = [];
  rows.forEach((r, i) => {
    try {
      const parsed = schema ? (schema.parse(r) as any) : r;
      valid.push(normalizeRow(table, parsed));
    } catch (e: any) {
      const reason = e?.issues?.[0]?.message || e?.message || "validation_failed";
      rejected.push({ row: i, reason, raw: r });
    }
  });
  const { unique, duplicated } = dedupeRows(table, valid);

  // ---- 2) Create import_jobs row --------------------------------------------
  let jobId: string | null = null;
  if (!skipJobLog) {
    const hash = await fileHash(file);
    const { data: job, error: jErr } = await client
      .from("import_jobs")
      .insert({
        user_id: userId ?? null,
        source,
        table_name: table,
        file_name: file?.name ?? null,
        file_size: file?.size ?? null,
        file_hash: hash,
        status: dryRun ? "running" : "queued",
        mode: dryRun ? "dry_run" : "apply",
        strict,
        chunk_size: chunkSize,
        rows_read: rows.length,
        rows_duplicated: duplicated,
        rows_failed: rejected.length,
        meta: { notes: notes ?? null },
      })
      .select("id")
      .single();
    if (jErr) throw jErr;
    jobId = job.id;
  }

  // Persist rejected rows so the operator can download an error report
  if (jobId && rejected.length) {
    const chunks = 200;
    for (let i = 0; i < rejected.length; i += chunks) {
      const slice = rejected.slice(i, i + chunks).map((r) => ({
        job_id: jobId,
        row_index: r.row,
        kind: "rejected",
        reason: r.reason,
        raw: r.raw as any,
      }));
      await client.from("import_job_rows").insert(slice);
    }
  }

  // ---- 3) Dry-run short-circuit ---------------------------------------------
  if (dryRun) {
    if (jobId) {
      await client.rpc("import_job_finalize", {
        _job: jobId,
        _status: "completed",
        _stats: {
          duration_ms: Date.now() - startedAt,
          rows_read: rows.length,
          rows_inserted: 0,
          rows_updated: 0,
          rows_skipped: rejected.length,
          rows_duplicated: duplicated,
          rows_failed: 0,
          resume_cursor: 0,
          error_summary: "dry_run",
        },
      });
    }
    return {
      jobId, written: 0, inserted: 0, updated: 0, deduped: duplicated,
      failed: rejected.length, read: rows.length,
      durationMs: Date.now() - startedAt, status: "dry_run",
    };
  }

  // ---- 4) Acquire lock -------------------------------------------------------
  if (jobId) {
    const maxWaitMs = 60_000;
    const waitStart = Date.now();
    // Simple backoff queue: poll until lock acquired or timeout.
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { data: ok } = await client.rpc("import_acquire_lock", {
        _table: table, _job: jobId,
      });
      if (ok) break;
      if (Date.now() - waitStart > maxWaitMs) {
        await client.rpc("import_job_finalize", {
          _job: jobId, _status: "failed",
          _stats: { error_summary: "lock_timeout", duration_ms: Date.now() - startedAt },
        });
        throw new Error("عملية استيراد أخرى قيد التنفيذ على نفس الجدول — حاول لاحقاً");
      }
      await new Promise((r) => setTimeout(r, 750));
    }
    await client.from("import_jobs").update({
      status: "running", started_at: new Date().toISOString(),
    }).eq("id", jobId);
  }

  // ---- 5) Chunked upserts via atomic RPC ------------------------------------
  let inserted = 0;
  let updated = 0;
  let failed = 0;
  let cursor = 0;
  const total = unique.length;
  const t0 = Date.now();
  const failedRows: Array<{ row: number; reason: string; raw: any }> = [];
  const failedChunkOffsets: number[] = [];

  try {
    for (let i = 0; i < unique.length; i += chunkSize) {
      // إعادة محاولة انتقائية: نتخطى كل الشرائح التي نجحت سابقاً.
      if (retryOffsets && !retryOffsets.includes(i)) continue;
      // Cancellation checks
      if (signal?.aborted) throw new Error("cancelled_by_user");
      // بوابة الإيقاف المؤقت — تُفحص عند حدود الشريحة فقط حفاظاً على الذرية.
      if (control?.isPaused()) {
        onProgress?.({
          processed: cursor, total, inserted, updated, failed,
          etaMs: null, phase: "write", paused: true,
          failedChunks: failedChunkOffsets.length,
        });
        await control.waitWhilePaused();
      }
      if (jobId) {
        const { data: st } = await client
          .from("import_jobs").select("status").eq("id", jobId).maybeSingle();
        if (st?.status === "cancelled") throw new Error("cancelled_by_user");
      }

      const chunk = unique.slice(i, i + Math.min(chunkSize, MAX_ROWS_IN_MEMORY));
      // لا تُحمَّل مجموعة البيانات كاملة في الذاكرة: الحد الأقصى شريحة واحدة.
      assertStreamable(chunk.length);
      if (writer) {
        // مسار كتابة مخصّص (جدول العملاء) — لا RPC عام ولا لقطة تراجع.
        const res = await writer(chunk, i);
        inserted += res.inserted;
        updated += res.updated;
        failed += res.failedRows.length;
        failedRows.push(...res.failedRows);
      } else {
      try {
        // نسخة احتياطية للصفوف الحالية قبل الكتابة — تتيح «تراجع عن آخر استيراد».
        if (jobId) {
          const keys = chunk.map((r: any) =>
            Object.fromEntries(key.cols.map((c) => [c, r[c] == null ? null : String(r[c])])),
          );
          const { error: snapErr } = await client.rpc("import_capture_snapshot", {
            _job: jobId, _table: table, _key_cols: key.cols, _keys: keys as any,
          });
          if (snapErr && strict) throw snapErr;
        }
        // ميزانية زمنية لكل شريحة: تُلغى بأمان عند التجاوز بدل تعليق المهمة.
        const { data, error } = (await withJobBudget("import_chunk", () =>
          measure("import_chunk", () =>
            client.rpc("import_upsert_chunk", {
              _table: table,
              _rows: chunk as any,
              _on_conflict: onConflict,
            }),
          ),
        )) as { data: any; error: any };

        if (error) throw error;
        inserted += Number((data as any)?.inserted ?? 0);
        updated += Number((data as any)?.updated ?? 0);
      } catch (chunkErr: any) {
        if (strict) throw chunkErr;
        // عزل الصفوف المعطوبة: بدل إسقاط الدفعة كاملة نقسّمها حتى الصف الواحد،
        // فتُكتب كل الصفوف السليمة ويُسجَّل الصف المخالف وحده.
        const res = await writeWithIsolation(client, table, chunk, onConflict, i, signal);
        inserted += res.inserted;
        updated += res.updated;
        failed += res.failedRows.length;
        failedRows.push(...res.failedRows);
        if (res.failedRows.length) failedChunkOffsets.push(i);
      }
      }


      cursor = i + chunk.length;

      // Update progress in DB + fire callback
      if (jobId) {
        await client.from("import_jobs").update({
          rows_inserted: inserted, rows_updated: updated,
          rows_failed: failed + rejected.length, resume_cursor: cursor,
        }).eq("id", jobId);
      }

      if (onProgress) {
        const elapsed = Date.now() - t0;
        const rate = cursor / Math.max(elapsed, 1);
        const etaMs = total > cursor ? Math.round((total - cursor) / Math.max(rate, 0.001)) : 0;
        const rowsPerSec = Math.round((cursor / Math.max(elapsed, 1)) * 1000);
        onProgress({
          processed: cursor, total, inserted, updated, failed, etaMs,
          phase: "write", rowsPerSec, paused: false,
          failedChunks: failedChunkOffsets.length,
        });
      }

      // Yield to keep UI responsive
      await new Promise((r) => setTimeout(r, 0));
    }

    // Persist failed rows detail
    if (jobId && failedRows.length) {
      const chunks = 200;
      for (let i = 0; i < failedRows.length; i += chunks) {
        const slice = failedRows.slice(i, i + chunks).map((r) => ({
          job_id: jobId,
          row_index: r.row,
          kind: "failed",
          reason: r.reason,
          raw: r.raw as any,
        }));
        await client.from("import_job_rows").insert(slice);
      }
    }

    const status = failed === 0 ? "completed" : strict ? "failed" : "completed";
    if (jobId) {
      await client.rpc("import_job_finalize", {
        _job: jobId, _status: status,
        _stats: {
          duration_ms: Date.now() - startedAt,
          rows_read: rows.length,
          rows_inserted: inserted,
          rows_updated: updated,
          rows_skipped: rejected.length,
          rows_duplicated: duplicated,
          rows_failed: failed,
          resume_cursor: cursor,
        },
      });
      await client.rpc("import_release_lock", { _table: table, _job: jobId });
    }

    return {
      jobId, written: inserted + updated, inserted, updated,
      deduped: duplicated, failed: failed + rejected.length, read: rows.length,
      durationMs: Date.now() - startedAt,
      status: status as ImportJobResult["status"],
      failedChunkOffsets: [...failedChunkOffsets],
    };
  } catch (fatal: any) {
    if (jobId) {
      const isCancel = String(fatal?.message).includes("cancelled_by_user");
      await client.rpc("import_job_finalize", {
        _job: jobId, _status: isCancel ? "cancelled" : "failed",
        _stats: {
          duration_ms: Date.now() - startedAt,
          rows_read: rows.length,
          rows_inserted: inserted,
          rows_updated: updated,
          rows_skipped: rejected.length,
          rows_duplicated: duplicated,
          rows_failed: failed,
          resume_cursor: cursor,
          error_summary: fatal?.message ?? "fatal",
        },
      });
      await client.rpc("import_release_lock", { _table: table, _job: jobId });
    }
    throw fatal;
  }
}

// ---------- Undo (rollback) ---------------------------------------------------

export type UndoImportResult = { deleted: number; restored: number };

/**
 * التراجع عن مهمة استيراد كاملة باستخدام النسخ الاحتياطية الملتقطة قبل كل دفعة.
 * يعيد الصفوف المعدَّلة إلى قيمها السابقة ويحذف الصفوف التي أنشأها الاستيراد فقط.
 */
export async function undoImportJob(client: any, jobId: string): Promise<UndoImportResult> {
  const { data, error } = await client.rpc("import_undo_job", { _job: jobId });
  if (error) throw error;
  return {
    deleted: Number((data as any)?.deleted ?? 0),
    restored: Number((data as any)?.restored ?? 0),
  };
}

// ---------- Legacy compatibility ---------------------------------------------


/** @deprecated — use runImportJob. Kept as a thin wrapper so existing code paths continue to run through the unified engine. */
export async function upsertBatch<T extends Record<string, any>>(
  client: any,
  table: string,
  rows: T[],
  chunkSize = 500,
): Promise<{ written: number; deduped: number }> {
  const res = await runImportJob({
    client, table, rows, chunkSize, source: "ui_legacy", skipJobLog: false,
  });
  return { written: res.written, deduped: res.deduped };
}

/** Kept for callers that still want the pre-flight preview shape. */
export function prepareUpsertBatch<T extends Record<string, any>>(
  table: string,
  rows: T[],
): { rows: T[]; onConflict: string; deduped: number } {
  const normalized = rows.map((r) => normalizeRow(table, r));
  const { unique, duplicated } = dedupeRows(table, normalized);
  return { rows: unique, onConflict: onConflictOf(table), deduped: duplicated };
}
