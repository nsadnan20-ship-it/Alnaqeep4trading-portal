/**
 * سجل تدقيق الذكاء الاصطناعي — المرحلة السابعة (بند 1).
 * سجل مستقل لعمليات وحدات الذكاء، مقروء من `audit_logs` بترشيح المسار.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Shield, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PermissionGuard } from "@/components/admin/PermissionGuard";
import { ExportMenu } from "@/components/reports/ExportMenu";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/admin/ai/audit")({
  head: () => ({
    meta: [
      { title: "تدقيق الذكاء الاصطناعي | بوابة العامري" },
      { name: "description", content: "سجل مستقل لكل عمليات منصة الذكاء الاصطناعي داخل بوابة العامري." },
      { property: "og:title", content: "تدقيق الذكاء الاصطناعي" },
      { property: "og:description", content: "من نفّذ، وماذا نفّذ، ومتى — لكل عملية ذكاء اصطناعي." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGuard permission="ai.audit.view">
      <AiAudit />
    </PermissionGuard>
  ),
});

interface Row extends Record<string, unknown> {
  id: string; created_at: string; actor_name: string | null;
  action: string; entity: string; entity_id: string | null; meta: unknown;
}

function AiAudit() {
  const q = useQuery({
    queryKey: ["ai", "audit"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audit_logs")
        .select("id,created_at,actor_name,action,entity,entity_id,meta")
        .or("action.like.ai.%,action.like.dev-ai.%,entity.like.ai_%")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as unknown as Row[];
    },
  });

  const rows = q.data ?? [];
  const columns = [
    { key: "created_at", header: "التاريخ", kind: "datetime" as const },
    { key: "actor_name", header: "المنفّذ" },
    { key: "action", header: "العملية" },
    { key: "entity", header: "الكيان" },
    { key: "entity_id", header: "المعرّف" },
  ];

  return (
    <div className="space-y-4" dir="rtl">
      <header className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-lg font-extrabold flex items-center gap-2"><Shield className="w-5 h-5 text-primary" /> تدقيق الذكاء الاصطناعي</h1>
        <div className="flex gap-2">
          <button onClick={() => void q.refetch()} className="h-10 px-3 rounded-lg border font-bold text-sm flex items-center gap-1"><RefreshCw className="w-4 h-4" /> تحديث</button>
          <ExportMenu rows={rows} columns={columns} permission="reports.export"
            meta={{ reportId: "ai.audit", title: "تدقيق الذكاء الاصطناعي", source: "audit_logs", sensitive: true, actor: "مستخدم النظام" }} />
        </div>
      </header>

      <div className="rounded-2xl border bg-card overflow-auto">
        <table className="w-full text-[12px]">
          <thead className="bg-muted"><tr>{columns.map((c) => <th key={c.key} className="p-2 text-right font-bold">{c.header}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="p-2 whitespace-nowrap">{formatDateTime(r.created_at)}</td>
                <td className="p-2">{r.actor_name ?? "—"}</td>
                <td className="p-2 font-mono">{r.action}</td>
                <td className="p-2">{r.entity}</td>
                <td className="p-2 max-w-40 truncate">{r.entity_id ?? "—"}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={columns.length} className="p-6 text-center text-muted-foreground">لا توجد عمليات مسجّلة</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
