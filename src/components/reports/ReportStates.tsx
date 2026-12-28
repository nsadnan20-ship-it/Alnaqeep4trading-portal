/**
 * حالات التقارير الموحّدة — المرحلة السادسة (بند 3-4 و 11)
 * Loading / Empty / Error بمظهر واحد عبر كل التقارير والصفحات.
 */
import type { ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2, RefreshCw, ShieldAlert } from "lucide-react";
import { userMessage } from "@/lib/errors/app-error";

export function ReportLoading({ label = "جارٍ تحميل البيانات…", rows = 6 }: { label?: string; rows?: number }) {
  return (
    <div className="space-y-3" role="status" aria-live="polite">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" /> {label}
      </div>
      <div className="space-y-2">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-9 rounded-lg bg-muted/60 animate-pulse" />
        ))}
      </div>
    </div>
  );
}

export function ReportEmpty({
  title = "لا توجد بيانات",
  hint = "جرّب توسيع الفترة أو تعديل عوامل التصفية.",
  action,
}: {
  title?: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      <Inbox className="w-10 h-10 text-muted-foreground/60" />
      <p className="font-semibold">{title}</p>
      <p className="text-sm text-muted-foreground max-w-sm">{hint}</p>
      {action}
    </div>
  );
}

export function ReportError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  // لا يُعرض Stack Trace للمستخدم النهائي — الرسالة الآمنة فقط.
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
      <AlertTriangle className="w-9 h-9 text-destructive" />
      <p className="font-semibold">تعذّر تحميل التقرير</p>
      <p className="text-sm text-muted-foreground max-w-md">{userMessage(error)}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="h-9 px-3 rounded-lg border text-sm font-semibold flex items-center gap-1"
        >
          <RefreshCw className="w-4 h-4" /> إعادة المحاولة
        </button>
      )}
    </div>
  );
}

export function ReportDenied({ permission }: { permission?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      <ShieldAlert className="w-9 h-9 text-muted-foreground" />
      <p className="font-semibold">لا تملك صلاحية عرض هذا التقرير</p>
      {permission && <p className="text-xs text-muted-foreground">الصلاحية المطلوبة: {permission}</p>}
    </div>
  );
}

/** تحذير جودة البيانات (بند 3-8). */
export function DataQualityWarning({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

/**
 * غلاف موحّد لحالات الاستعلام: يختار Loading / Error / Empty / المحتوى.
 */
export function ReportState({
  isLoading,
  error,
  isEmpty,
  onRetry,
  emptyTitle,
  emptyHint,
  children,
}: {
  isLoading?: boolean;
  error?: unknown;
  isEmpty?: boolean;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyHint?: string;
  children: ReactNode;
}) {
  if (isLoading) return <ReportLoading />;
  if (error) return <ReportError error={error} {...(onRetry ? { onRetry } : {})} />;
  if (isEmpty)
    return <ReportEmpty {...(emptyTitle ? { title: emptyTitle } : {})} {...(emptyHint ? { hint: emptyHint } : {})} />;
  return <>{children}</>;
}
