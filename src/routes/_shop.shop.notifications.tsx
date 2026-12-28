import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRealtime } from "@/lib/realtime/channel";
import { useEffect } from "react";
import { Bell, CheckCheck, FileSpreadsheet, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

export const Route = createFileRoute("/_shop/shop/notifications")({
  component: NotifsPage,
});

function NotifsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();

  // الإشعارات العامة فقط — تحديثات حالة الطلبات تظهر في تبويب «طلباتي».
  const { data: notifs } = useQuery({
    queryKey: ["my-notifs"],
    queryFn: async () =>
      (await supabase
        .from("notifications")
        .select("*")
        .is("order_id", null)
        .order("created_at", { ascending: false })
        .limit(100)).data ?? [],
  });


  // Realtime: new notifications arrive instantly
  useRealtime(user ? `notifs-${user.id}` : null, [{ table: "notifications" }], () => {
    qc.invalidateQueries({ queryKey: ["my-notifs"] });
    qc.invalidateQueries({ queryKey: ["notif-count"] });
  }, [user?.id, qc]);

  const markOne = async (id: string) => {
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).is("read_at", null);
    qc.invalidateQueries({ queryKey: ["my-notifs"] });
    qc.invalidateQueries({ queryKey: ["notif-count"] });
  };

  const markAll = async () => {
    if (!user || !notifs) return;
    const ids = notifs.filter((n: any) => !n.read_at && (n.audience !== "user" || n.user_id === user.id)).map((n: any) => n.id);
    if (!ids.length) return;
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids);
    qc.invalidateQueries({ queryKey: ["my-notifs"] });
    qc.invalidateQueries({ queryKey: ["notif-count"] });
    toast.success("تم تعليم الكل كمقروء");
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Bell className="w-5 h-5 text-primary" /> الإشعارات
        </h2>
        <button onClick={markAll} className="text-xs text-primary font-semibold flex items-center gap-1 hover:underline">
          <CheckCircle2 className="w-4 h-4" /> تعليم الكل كمقروء
        </button>
      </div>
      <div className="bg-card border rounded-2xl divide-y overflow-hidden">
        {(notifs ?? []).map((n: any) => {
          const unread = !n.read_at;
          const inner = (
            <div className={`p-4 transition ${unread ? "bg-primary/5" : "hover:bg-muted/40"}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold flex items-center gap-2">
                  {unread && <span className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                  {n.order_id && <FileSpreadsheet className="w-4 h-4 text-primary" />}
                  {n.title}
                </div>
                {n.read_at && <CheckCheck className="w-4 h-4 text-primary shrink-0" />}
              </div>
              {n.body && <div className="text-sm text-muted-foreground mt-1">{n.body}</div>}
              <div className="text-xs text-muted-foreground mt-1">{new Date(n.created_at).toLocaleString("ar")}</div>
            </div>
          );
          return n.order_id ? (
            <Link
              key={n.id}
              to="/shop/order/$id"
              params={{ id: n.order_id }}
              onClick={() => unread && markOne(n.id)}
              className="block"
            >
              {inner}
            </Link>
          ) : (
            <button
              key={n.id}
              type="button"
              onClick={() => unread && markOne(n.id)}
              className="w-full text-right"
            >
              {inner}
            </button>
          );
        })}
        {!notifs?.length && (
          <div className="p-10 text-center">
            <Bell className="w-12 h-12 text-muted-foreground mx-auto" />
            <p className="text-muted-foreground mt-3 text-sm">لا توجد إشعارات</p>
          </div>
        )}
      </div>
    </div>
  );
}
