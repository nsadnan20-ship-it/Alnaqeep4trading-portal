import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { decideImportGate, type PriorJob, type DuplicateAction } from "./import-gate.logic";
export type { DuplicateAction, ImportGateResult } from "./import-gate.logic";

/**
 * بوابة الاستيراد الخادمية — تُنفَّذ على الخادم قبل أي كتابة:
 *   1) بوابات درجة الجودة (DQS).
 *   2) كشف التكرار عبر SHA-256 للملف + الجدول الهدف.
 * الرفض هنا نهائي ولا يمكن تجاوزه من الواجهة.
 */

export interface ImportGateInput {
  table: string;
  fileHash: string | null;
  fileName?: string | null;
  score: number;
  /** اعتماد بشري صريح لحالة الإيقاف (50–74) */
  humanApproved?: boolean;
  duplicateAction?: DuplicateAction;
}

export const evaluateImportGate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: ImportGateInput) => d)
  .handler(async ({ data, context }) => {
    const supabase = context.supabase;
    let prior: PriorJob[] = [];
    if (data.fileHash) {
      const { data: rows } = await supabase
        .from("import_jobs")
        .select("id, created_at, file_name, rows_inserted, rows_updated")
        .eq("file_hash", data.fileHash)
        .eq("table_name", data.table)
        .eq("mode", "apply")
        .eq("status", "completed")
        .order("created_at", { ascending: false })
        .limit(50);
      prior = (rows ?? []).map((j: any) => ({
        jobId: j.id,
        at: j.created_at ?? null,
        fileName: j.file_name ?? null,
        inserted: Number(j.rows_inserted ?? 0),
        updated: Number(j.rows_updated ?? 0),
      }));
    }
    // القرار النهائي على الخادم — الرفض هنا لا يمكن تجاوزه من الواجهة.
    return decideImportGate({
      score: data.score,
      humanApproved: !!data.humanApproved,
      hasHash: !!data.fileHash,
      prior,
      action: data.duplicateAction ?? null,
    });
  });
