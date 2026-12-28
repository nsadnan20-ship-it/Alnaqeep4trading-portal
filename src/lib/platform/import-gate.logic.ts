/**
 * منطق بوابة الاستيراد (DQS + كشف التكرار) — نقي وقابل للاختبار،
 * يُستدعى حصراً من الدالة الخادمية `evaluateImportGate`.
 */
import { evaluateDqs, type DqsVerdict } from "./dqs";

export type DuplicateAction = "ignore" | "replace" | "merge" | "new_version";

export interface PriorJob {
  jobId: string;
  at: string | null;
  fileName: string | null;
  inserted: number;
  updated: number;
}

export interface ImportGateResult {
  dqs: DqsVerdict;
  duplicate: PriorJob | null;
  duplicateAction: DuplicateAction | null;
  proceed: boolean;
  /** رقم النسخة (عدد مرات استيراد نفس البصمة + 1) */
  version: number;
  reason: string | null;
}

export interface GateDecisionInput {
  score: number;
  humanApproved: boolean;
  hasHash: boolean;
  prior: readonly PriorJob[];
  action: DuplicateAction | null;
}

/** مفتاح التكرار المعتمد: بصمة الملف SHA-256 + الجدول الهدف. */
export const duplicateKey = (fileHash: string, table: string) => `${fileHash}:${table}`;

export function decideImportGate(input: GateDecisionInput): ImportGateResult {
  const dqs = evaluateDqs(input.score);
  if (dqs.decision === "reject") throw new Error(`DQS_REJECTED: ${dqs.message}`);
  if (dqs.decision === "hold" && !input.humanApproved) throw new Error(`DQS_HOLD: ${dqs.message}`);

  const version = input.hasHash ? input.prior.length + 1 : 1;
  const duplicate = input.prior[0] ?? null;

  if (duplicate) {
    if (!input.action) {
      throw new Error(
        `DUPLICATE_FILE: هذا الملف مستورد مسبقًا لنفس الجدول (${duplicate.fileName ?? ""}) — اختر إجراء التكرار: تجاهل / استبدال / دمج / نسخة جديدة.`,
      );
    }
    if (input.action === "ignore") {
      return { dqs, duplicate, duplicateAction: "ignore", proceed: false, version, reason: "duplicate_ignored" };
    }
    return {
      dqs, duplicate, duplicateAction: input.action, proceed: true, version,
      reason: `duplicate_${input.action}`,
    };
  }

  return { dqs, duplicate: null, duplicateAction: null, proceed: true, version, reason: null };
}
