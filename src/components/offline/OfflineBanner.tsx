/**
 * شريط حالة الاتصال والمزامنة — يظهر في كل شاشات التطبيق.
 */
import { useState } from "react";
import { CloudOff, RefreshCw, Check, Clock, AlertTriangle, ChevronDown, Upload } from "lucide-react";
import { useOfflineSync } from "@/hooks/use-offline";
import { retryOp, type SyncOp } from "@/lib/offline/sync-queue";
import { OFFLINE_MESSAGE } from "@/lib/offline/guards";

const STATUS_LABEL: Record<SyncOp["status"], string> = {
  pending: "معلّق",
  sending: "جارٍ الإرسال",
  done: "تم",
  failed: "فشل",
};

function StatusIcon({ status }: { status: SyncOp["status"] }) {
  if (status === "done") return <Check className="h-3.5 w-3.5" />;
  if (status === "sending") return <Upload className="h-3.5 w-3.5 animate-pulse" />;
  if (status === "failed") return <AlertTriangle className="h-3.5 w-3.5" />;
  return <Clock className="h-3.5 w-3.5" />;
}

export default function OfflineBanner() {
  const { online, queue, log, pending, sending, failed, flush } = useOfflineSync();
  const [open, setOpen] = useState(false);

  const active = queue.length > 0;
  if (online && !active) return null;

  return (
    <div className="sticky top-0 z-50 w-full" dir="rtl">
      <div
        className={
          online
            ? "bg-primary/10 text-foreground border-b border-primary/20"
            : "bg-destructive/10 text-foreground border-b border-destructive/20"
        }
      >
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-3 py-2 text-xs sm:text-sm">
          {online ? (
            <RefreshCw className="h-4 w-4 shrink-0 text-primary" />
          ) : (
            <CloudOff className="h-4 w-4 shrink-0 text-destructive" />
          )}
          <span className="flex-1 font-semibold">
            {online
              ? `جارٍ استئناف المزامنة — ${pending + sending} عملية بانتظار التأكيد`
              : OFFLINE_MESSAGE}
          </span>
          {failed > 0 && (
            <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-bold text-destructive">
              {failed} فشل
            </span>
          )}
          {active && (
            <button
              onClick={() => setOpen((v) => !v)}
              className="flex items-center gap-1 rounded-md px-2 py-1 font-semibold hover:bg-background/60"
            >
              سجل المزامنة
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
          )}
          {online && active && (
            <button
              onClick={flush}
              className="rounded-md bg-primary px-2 py-1 text-[11px] font-bold text-primary-foreground"
            >
              مزامنة الآن
            </button>
          )}
        </div>

        {open && (
          <div className="mx-auto max-w-5xl space-y-1 px-3 pb-3">
            {[...queue, ...log.slice(0, 5)].map((op) => (
              <div
                key={op.id + op.status}
                className="flex items-center gap-2 rounded-lg bg-background/70 px-2 py-1.5 text-[11px]"
              >
                <StatusIcon status={op.status} />
                <span className="flex-1 truncate font-medium">{op.label}</span>
                <span className="text-muted-foreground">{STATUS_LABEL[op.status]}</span>
                {op.status === "failed" && (
                  <button onClick={() => retryOp(op.id)} className="font-bold text-primary">
                    إعادة المحاولة
                  </button>
                )}
              </div>
            ))}
            <p className="pt-1 text-[10px] text-muted-foreground">
              «محفوظ على الجهاز» يعني أن العملية لم تُؤكَّد بعد على الخادم؛ «تم» يعني أنها تمت مزامنتها فعليًا.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
