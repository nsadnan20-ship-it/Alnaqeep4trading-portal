import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRealtime } from "@/lib/realtime/channel";
import { notificationsRepo, ordersRepo } from "@/lib/data";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Bell, Send, Trash2, FileSpreadsheet } from "lucide-react";
import { ALL_TIERS, TIER_LABEL } from "@/lib/tiers";
import type { Tier } from "@/hooks/use-auth";
import { logAudit } from "@/lib/audit";

export const Route = createFileRoute("/admin/notifications")({
  component: AdminNotifs,
});

function AdminNotifs() {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<"broadcast" | "tier">("broadcast");
  const [tier, setTier] = useState<Tier>("retail");
  const [busy, setBusy] = useState(false);

  const { data: list } = useQuery({
    queryKey: ["admin-notifs"],
    queryFn: () => notificationsRepo.listAdmin(100),
  });

  // Realtime for admin notifications feed + admin unread badge
  useRealtime("admin-notifs-live", [{ table: "notifications" }], () => {
    qc.invalidateQueries({ queryKey: ["admin-notifs"] });
    qc.invalidateQueries({ queryKey: ["admin-unread"] });
  }, [qc]);

  const markRead = async (n: any) => {
    const patch: any = { read_at: new Date().toISOString() };
    // If this is an incoming-order notification, promote it to "received" and move the order to review.
    if (n.order_id && n.title === "طلب وارد") {
      patch.title = "تم استلام الطلب";
      // Best-effort: move a still-pending order to reviewing on admin acknowledgement.
      const ord = await ordersRepo.getById(n.order_id);
      if (ord && (ord as any).status === "pending") {
        await ordersRepo.setStatus(n.order_id, "reviewing");
      }
    }
    await notificationsRepo.markRead(n.id, patch);
    qc.invalidateQueries({ queryKey: ["admin-notifs"] });
    qc.invalidateQueries({ queryKey: ["admin-unread"] });
    qc.invalidateQueries({ queryKey: ["admin-orders"] });
  };

  const send = async () => {
    if (!title.trim()) return toast.error("أدخل العنوان");
    setBusy(true);
    const { data: { user } } = await supabase.auth.getUser();
    const row: any = {
      audience, title: title.trim(), body: body || null,
      created_by: user?.id, user_id: null, tier: audience === "tier" ? tier : null,
    };
    const { error } = await supabase.from("notifications").insert(row);
    setBusy(false);
    if (error) return toast.error(error.message);
    await logAudit("notification", "notification", undefined, { audience, tier: row.tier, title });
    setTitle(""); setBody("");
    qc.invalidateQueries({ queryKey: ["admin-notifs"] });
    toast.success("تم الإرسال");
  };

  const del = async (id: string) => {
    if (!confirm("حذف الإشعار؟")) return;
    await supabase.from("notifications").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["admin-notifs"] });
  };

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold flex items-center gap-2"><Bell className="w-5 h-5 text-primary" /> مراسلة العملاء</h2>

      <div className="bg-card border rounded-2xl p-4 space-y-3">
        <div className="font-bold">إرسال إشعار جديد</div>
        <div className="flex gap-2 flex-wrap">
          <label className="flex items-center gap-1 text-sm"><input type="radio" checked={audience === "broadcast"} onChange={() => setAudience("broadcast")} /> جميع العملاء</label>
          <label className="flex items-center gap-1 text-sm"><input type="radio" checked={audience === "tier"} onChange={() => setAudience("tier")} /> فئة محددة</label>
          {audience === "tier" && (
            <select value={tier} onChange={(e) => setTier(e.target.value as Tier)} className="h-9 rounded border bg-background px-2 text-sm">
              {ALL_TIERS.map((t) => <option key={t} value={t}>{TIER_LABEL[t]}</option>)}
            </select>
          )}
        </div>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="العنوان" className="w-full h-11 rounded-lg border bg-background px-3" />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="نص الإشعار (اختياري)" className="w-full min-h-20 rounded-lg border bg-background p-3" />
        <button disabled={busy} onClick={send} className="h-11 px-5 rounded-lg bg-primary text-primary-foreground font-semibold flex items-center gap-2 disabled:opacity-60">
          <Send className="w-4 h-4" /> {busy ? "..." : "إرسال"}
        </button>
      </div>

      <div className="bg-card border rounded-2xl divide-y overflow-hidden">
        {(list ?? []).map((n: any) => {
          const unread = !n.read_at;
          const inner = (
            <div className={`p-3 flex items-start justify-between gap-3 transition ${unread ? "bg-primary/5" : ""}`}>
              <div className="flex-1 min-w-0">
                <div className="font-semibold flex items-center gap-2">
                  {unread && <span className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                  {n.order_id && <FileSpreadsheet className="w-4 h-4 text-primary" />}
                  {n.title}
                </div>
                {n.body && <div className="text-sm text-muted-foreground">{n.body}</div>}
                <div className="text-xs text-muted-foreground mt-1">
                  {n.audience === "broadcast" ? "الكل" : n.audience === "tier" ? `فئة: ${TIER_LABEL[n.tier as Tier]}` : n.audience === "admin" ? "إدارة" : "مستخدم"} · {new Date(n.created_at).toLocaleString("ar")}
                </div>
              </div>
              <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); del(n.id); }} className="text-destructive p-1"><Trash2 className="w-4 h-4" /></button>
            </div>
          );
          return n.order_id ? (
            <Link key={n.id} to="/admin/order/$id" params={{ id: n.order_id }} onClick={() => unread && markRead(n)} className="block">
              {inner}
            </Link>
          ) : (
            <div key={n.id} onClick={() => unread && markRead(n)}>{inner}</div>
          );
        })}
        {!list?.length && <div className="p-8 text-center text-muted-foreground text-sm">لا توجد إشعارات</div>}
      </div>
    </div>
  );
}
