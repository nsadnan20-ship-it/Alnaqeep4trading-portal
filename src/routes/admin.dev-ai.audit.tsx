import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listDevAiAudit } from "@/lib/dev-ai.functions";
import { ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/admin/dev-ai/audit")({
  component: AuditPage,
});

function AuditPage() {
  const fn = useServerFn(listDevAiAudit);
  const q = useQuery({ queryKey: ["dev-ai-audit"], queryFn: () => fn() });

  return (
    <div className="space-y-3">
      <div className="rounded-xl border bg-white p-4">
        <h2 className="font-bold flex items-center gap-2"><ShieldCheck className="w-4 h-4" /> سجل التدقيق</h2>
        <p className="text-xs text-muted-foreground mt-1">جميع قرارات الاعتماد/الرفض وإنشاء Pull Requests وتعديل الإعدادات مسجلة هنا.</p>
      </div>
      <div className="rounded-xl border bg-white overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs">
            <tr>
              <th className="p-2 text-right">التاريخ</th>
              <th className="p-2 text-right">الإجراء</th>
              <th className="p-2 text-right">الكيان</th>
              <th className="p-2 text-right">التفاصيل</th>
            </tr>
          </thead>
          <tbody>
            {(q.data?.events ?? []).map((e: any) => (
              <tr key={e.id} className="border-t">
                <td className="p-2 text-xs whitespace-nowrap">{new Date(e.created_at).toLocaleString("ar-EG")}</td>
                <td className="p-2 font-mono text-xs">{e.action}</td>
                <td className="p-2 text-xs">{e.entity ?? "-"}</td>
                <td className="p-2 text-xs text-muted-foreground truncate max-w-md">{e.meta ? JSON.stringify(e.meta) : "-"}</td>
              </tr>
            ))}
            {(q.data?.events ?? []).length === 0 && (
              <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">لا توجد أحداث بعد</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
