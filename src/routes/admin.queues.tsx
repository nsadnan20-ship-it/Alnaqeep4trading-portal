import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity, RefreshCw, ShieldAlert, Timer } from "lucide-react";
import { toast } from "sonner";
import { queueStats, recoverStuckEvents, type QueueStatRow } from "@/lib/platform/outbox";
import { QUEUES, QUEUE_BUDGETS, type QueueName } from "@/lib/platform/queues";

export const Route = createFileRoute("/admin/queues")({
  head: () => ({ meta: [{ title: "الأحداث والطوابير | لوحة التحكم" }] }),
  component: AdminQueues,
});

const STATUS_LABEL: Record<string, string> = {
  pending: "بالانتظار",
  processing: "قيد المعالجة",
  done: "منجزة",
  dead: "صندوق الرسائل الميتة",
};

function AdminQueues() {
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["outbox-stats"],
    refetchInterval: 15000,
    queryFn: queueStats,
  });

  const rows = (data ?? []) as QueueStatRow[];
  const get = (q: QueueName, status: string) =>
    rows.find((r) => r.queue === q && r.status === status)?.count ?? 0;
  const totalDead = rows.filter((r) => r.status === "dead").reduce((s, r) => s + r.count, 0);

  const runRecovery = async () => {
    try {
      const res = await recoverStuckEvents();
      toast.success(`تم تعافي ${res.recovered} حدث، وتحويل ${res.dead} إلى صندوق الرسائل الميتة`);
      void refetch();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Activity className="w-5 h-5 text-primary" /> الأحداث والطوابير
        </h2>
        <div className="flex items-center gap-2">
          <button onClick={runRecovery} className="h-9 px-3 rounded-md border hover:bg-muted flex items-center gap-1 text-sm">
            <Timer className="w-4 h-4" /> تعافي الأحداث العالقة
          </button>
          <button onClick={() => refetch()} className="h-9 px-3 rounded-md border hover:bg-muted flex items-center gap-1 text-sm">
            <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} /> تحديث
          </button>
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        كل حدث يُكتب داخل نفس معاملة العملية (Transactional Outbox)، ويُسلَّم مرة واحدة على الأقل مع تحصين
        المستهلكين ضد التكرار — أي نتيجة أعمال فعلية مرة واحدة تمامًا.
      </p>

      {totalDead > 0 && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-destructive" />
          يوجد {totalDead} حدث في صندوق الرسائل الميتة بعد استنفاد المحاولات — يحتاج مراجعة يدوية.
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="p-2 text-right">الطابور</th>
              {Object.keys(STATUS_LABEL).map((s) => (
                <th key={s} className="p-2 text-center">{STATUS_LABEL[s]}</th>
              ))}
              <th className="p-2 text-center">ميزانية الموارد</th>
            </tr>
          </thead>
          <tbody>
            {QUEUES.map((q) => {
              const b = QUEUE_BUDGETS[q];
              return (
                <tr key={q} className="border-t">
                  <td className="p-2 font-semibold">{q}</td>
                  {Object.keys(STATUS_LABEL).map((s) => (
                    <td key={s} className={`p-2 text-center ${s === "dead" && get(q, s) > 0 ? "text-destructive font-bold" : ""}`}>
                      {get(q, s)}
                    </td>
                  ))}
                  <td className="p-2 text-center text-xs text-muted-foreground">
                    دفعة {b.batchSize} · مهلة {b.timeoutMs / 1000}ث · ذاكرة {b.maxMemoryMB}م.ب · محاولات {b.maxAttempts}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">جارِ التحميل…</p>}
    </div>
  );
}
