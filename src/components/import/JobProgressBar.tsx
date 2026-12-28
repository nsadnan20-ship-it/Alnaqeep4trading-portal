/**
 * المرحلة 7 — شريط تقدّم غير مُجمِّد للمهام الثقيلة.
 * يعرض: المرحلة الحالية من خط المعالجة، النسبة، الصفوف المعالجة/المتبقية،
 * السرعة اللحظية، والوقت المتوقع؛ مع إلغاء، إيقاف مؤقت، وإعادة الشرائح الفاشلة.
 */
import { Loader2, Pause, Play, RefreshCw, XCircle } from "lucide-react";
import { IMPORT_PHASES, IMPORT_PHASE_LABEL, type ImportPhase, type ImportProgress } from "@/lib/import-upsert";

export function JobProgressBar({
  progress,
  phase,
  paused,
  onPause,
  onResume,
  onCancel,
  onRetryFailed,
}: {
  progress: ImportProgress | null;
  /** المرحلة المعروضة قبل بدء الكتابة (قراءة/اكتشاف/توحيد/تحقق/دمج). */
  phase: ImportPhase;
  paused: boolean;
  onPause?: () => void;
  onResume?: () => void;
  onCancel?: () => void;
  onRetryFailed?: () => void;
}) {
  const total = progress?.total ?? 0;
  const processed = progress?.processed ?? 0;
  const pct = total ? Math.min(100, Math.round((processed / total) * 100)) : 0;
  const remaining = Math.max(0, total - processed);
  const speed = progress?.rowsPerSec ?? 0;
  const eta = progress?.etaMs != null ? `${Math.ceil(progress.etaMs / 1000)} ث` : "—";
  const activePhase = progress?.phase ?? phase;
  const activeIdx = IMPORT_PHASES.indexOf(activePhase);

  return (
    <div className="rounded-lg border bg-card p-3 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-sm font-bold">
          {paused ? <Pause className="w-4 h-4 text-amber-500" /> : <Loader2 className="w-4 h-4 animate-spin text-primary" />}
          {paused ? "موقوف مؤقتاً" : IMPORT_PHASE_LABEL[activePhase]} — {pct}%
        </div>
        <div className="flex items-center gap-1">
          {paused
            ? onResume && (
                <button onClick={onResume} className="h-8 px-2 rounded border text-xs flex items-center gap-1 hover:bg-muted">
                  <Play className="w-3.5 h-3.5" /> استئناف
                </button>
              )
            : onPause && (
                <button onClick={onPause} className="h-8 px-2 rounded border text-xs flex items-center gap-1 hover:bg-muted">
                  <Pause className="w-3.5 h-3.5" /> إيقاف مؤقت
                </button>
              )}
          {onRetryFailed && (progress?.failedChunks ?? 0) > 0 && (
            <button onClick={onRetryFailed} className="h-8 px-2 rounded border text-xs flex items-center gap-1 hover:bg-muted">
              <RefreshCw className="w-3.5 h-3.5" /> إعادة الشرائح الفاشلة ({progress?.failedChunks})
            </button>
          )}
          {onCancel && (
            <button onClick={onCancel} className="h-8 px-2 rounded border text-xs text-destructive flex items-center gap-1 hover:bg-destructive/10">
              <XCircle className="w-3.5 h-3.5" /> إلغاء آمن
            </button>
          )}
        </div>
      </div>

      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div className={`h-full transition-all ${paused ? "bg-amber-500" : "bg-primary"}`} style={{ width: `${pct}%` }} />
      </div>

      <ol className="flex flex-wrap gap-1 text-[11px]">
        {IMPORT_PHASES.map((p, i) => (
          <li
            key={p}
            className={`px-2 py-0.5 rounded border ${
              i < activeIdx ? "bg-primary/10 border-primary/30 text-primary"
                : i === activeIdx ? "bg-primary text-primary-foreground border-primary"
                : "text-muted-foreground"
            }`}
          >
            {IMPORT_PHASE_LABEL[p]}
          </li>
        ))}
      </ol>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs text-muted-foreground">
        <span>معالج: {processed.toLocaleString("ar")} / {total.toLocaleString("ar")}</span>
        <span>متبقٍ: {remaining.toLocaleString("ar")}</span>
        <span>السرعة: {speed.toLocaleString("ar")} صف/ث</span>
        <span>الوقت المتوقع: {eta}</span>
      </div>
    </div>
  );
}
