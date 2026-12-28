/**
 * حوار تأكيد الخروج المركزي — المرحلة السابعة (بند 14).
 * يُستخدم في كل مكان بدل رسائل confirm المتفرقة.
 */
import { AlertTriangle, LogOut, X } from "lucide-react";
import type { ConfirmExitState } from "@/lib/ux/exit-guard";

export function ConfirmExitDialog({ state }: { state: ConfirmExitState }) {
  if (!state.open) return null;
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-foreground/50 backdrop-blur-sm p-4"
      dir="rtl"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm rounded-2xl border bg-card p-5 shadow-card">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <LogOut className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-extrabold text-base">{state.title}</h2>
            <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{state.description}</p>
          </div>
        </div>

        {state.reasons.length > 0 && (
          <div className="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="w-4 h-4" /> لديك بيانات غير محفوظة
            </div>
            <ul className="mt-1.5 space-y-0.5 list-disc pr-5 text-[13px]">
              {state.reasons.map((r) => <li key={r}>{r}</li>)}
            </ul>
          </div>
        )}

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => void state.confirm()}
            disabled={state.busy}
            className="flex-1 h-11 rounded-xl bg-primary text-primary-foreground font-bold disabled:opacity-60"
          >
            {state.busy ? "جارٍ..." : state.confirmLabel}
          </button>
          <button
            type="button"
            onClick={state.cancel}
            className="h-11 px-4 rounded-xl border font-bold flex items-center gap-1 hover:bg-muted"
          >
            <X className="w-4 h-4" /> إلغاء
          </button>
        </div>
      </div>
    </div>
  );
}
