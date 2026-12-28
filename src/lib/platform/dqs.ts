/**
 * بوابات درجة جودة البيانات (DQS Gates) — مرجع واحد للواجهة والخادم.
 *   90–100 : اعتماد مباشر
 *   75–89  : اعتماد مع تحذيرات
 *   50–74  : إيقاف لمراجعة بشرية
 *   < 50   : رفض ومنع المعالجة
 */
export type DqsDecision = "approve" | "approve_with_warnings" | "hold" | "reject";

export interface DqsVerdict {
  score: number;
  decision: DqsDecision;
  /** هل يُسمح بالكتابة على قاعدة البيانات؟ */
  allowed: boolean;
  /** هل يحتاج موافقة بشرية صريحة (override) قبل التنفيذ؟ */
  requiresHumanReview: boolean;
  message: string;
}

export const DQS_THRESHOLDS = { approve: 90, warn: 75, hold: 50 } as const;

export function evaluateDqs(score: number): DqsVerdict {
  const s = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  if (s >= DQS_THRESHOLDS.approve)
    return { score: s, decision: "approve", allowed: true, requiresHumanReview: false, message: `جودة البيانات ${s}% — اعتماد.` };
  if (s >= DQS_THRESHOLDS.warn)
    return {
      score: s, decision: "approve_with_warnings", allowed: true, requiresHumanReview: false,
      message: `جودة البيانات ${s}% — اعتماد مع تحذيرات، راجع ملاحظات الجودة.`,
    };
  if (s >= DQS_THRESHOLDS.hold)
    return {
      score: s, decision: "hold", allowed: false, requiresHumanReview: true,
      message: `جودة البيانات ${s}% — موقوف لمراجعة بشرية، يلزم اعتماد صريح من مسؤول قبل التنفيذ.`,
    };
  return {
    score: s, decision: "reject", allowed: false, requiresHumanReview: false,
    message: `جودة البيانات ${s}% — مرفوض، لا يمكن معالجة هذا الملف.`,
  };
}

export const DQS_LABELS: Record<DqsDecision, string> = {
  approve: "اعتماد",
  approve_with_warnings: "اعتماد مع تحذيرات",
  hold: "إيقاف لمراجعة بشرية",
  reject: "مرفوض",
};
