import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRealtime } from "@/lib/realtime/channel";

import { ClipboardList, RefreshCw, ChevronLeft, ShoppingBag } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useCart } from "@/hooks/use-cart";
import { useAuth } from "@/hooks/use-auth";
import { OrderProgress, STATUS_LABEL, STATUS_BADGE } from "@/components/OrderProgress";

export const Route = createFileRoute("/_shop/shop/orders")({
  component: OrdersPage,
});

function OrdersPage() {
  const qc = useQueryClient();
  const nav = useNavigate();
  const { clear, add } = useCart();
  const { profile, user } = useAuth();

  const { data: orders } = useQuery({
    queryKey: ["my-orders"],
    queryFn: async () => (await supabase
      .from("orders")
      .select("id,order_number,order_code,status,total,notes,created_at,order_status_history(status),order_items(product_id,product_name,quantity,unit_price,subtotal,products(image_url,unit))")
      .order("created_at", { ascending: false })).data ?? [],
  });

  // تحديثات حالة الطلبات غير المقروءة — تُعرض كشارة «جديد» على الطلب نفسه.
  const { data: orderUpdates } = useQuery({
    queryKey: ["order-updates", user?.id],
    enabled: !!user,
    queryFn: async () => (await supabase
      .from("notifications")
      .select("id,order_id")
      .eq("user_id", user!.id)
      .is("read_at", null)
      .not("order_id", "is", null)).data ?? [],
  });
  const updatedOrderIds = new Set((orderUpdates ?? []).map((n: any) => n.order_id));

  // Realtime: refresh whenever any of my orders change
  useRealtime(user ? `user-orders-${user.id}` : null, [
    { table: "orders", filter: `user_id=eq.${user?.id ?? ""}` },
  ], () => {
    qc.invalidateQueries({ queryKey: ["my-orders"] });
    qc.invalidateQueries({ queryKey: ["order-updates"] });
  }, [user?.id, qc]);

  // فتح الطلب يُعلّم تحديثاته كمقروءة (تختفي الشارة من التبويب).
  const markOrderRead = async (orderId: string) => {
    if (!updatedOrderIds.has(orderId)) return;
    await supabase.from("notifications").update({ read_at: new Date().toISOString() })
      .eq("order_id", orderId).is("read_at", null);
    qc.invalidateQueries({ queryKey: ["order-updates"] });
    qc.invalidateQueries({ queryKey: ["order-updates-count"] });
  };


  const reorder = async (o: any) => {
    if (!profile) return;
    const ids = o.order_items.map((it: any) => it.product_id).filter(Boolean);
    const { data: prices } = await supabase.from("product_prices").select("product_id,price").eq("tier", profile.tier).in("product_id", ids);
    const priceMap = new Map((prices ?? []).map((p: any) => [p.product_id, Number(p.price)]));
    clear();
    for (const it of o.order_items) {
      const price = priceMap.get(it.product_id) ?? Number(it.unit_price);
      add({
        productId: it.product_id,
        name: it.product_name,
        price,
        image: it.products?.image_url ?? null,
        unit: it.products?.unit ?? "قطعة",
      }, it.quantity);
    }
    toast.success("تم تحميل الطلب للتعديل — راجع الطلب");
    nav({ to: "/shop/cart" });
  };

  if (!orders?.length) {
    return (
      <div className="text-center py-16">
        <ClipboardList className="w-16 h-16 text-muted-foreground mx-auto" />
        <p className="text-muted-foreground mt-4">لا توجد طلبات بعد</p>
        <Link to="/shop" className="inline-flex mt-4 items-center gap-2 bg-primary text-primary-foreground px-5 py-2 rounded-lg font-semibold">
          <ShoppingBag className="w-4 h-4" /> تسوّق الآن
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h2 className="text-xl font-bold">طلباتي</h2>
      {orders.map((o: any) => {
        const itemCount = (o.order_items ?? []).reduce((s: number, it: any) => s + Number(it.quantity || 0), 0);
        const hasUpdate = updatedOrderIds.has(o.id);
        return (
          <Link
            key={o.id}
            to="/shop/order/$id"
            params={{ id: o.id }}
            onClick={() => { void markOrderRead(o.id); }}
            className={`block bg-card border rounded-2xl overflow-hidden hover:shadow-card transition group ${hasUpdate ? "ring-2 ring-primary/40" : ""}`}
          >
            <div className="p-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-extrabold text-primary truncate flex items-center gap-2">
                  {o.order_code || `طلب #${o.order_number}`}
                  {hasUpdate && (
                    <span className="bg-destructive text-destructive-foreground rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0">
                      تحديث جديد
                    </span>
                  )}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">{new Date(o.created_at).toLocaleString("ar")}</div>
                <div className="text-xs mt-1 text-muted-foreground">
                  {o.order_items.length} صنف · {itemCount} قطعة
                </div>
              </div>

              <div className="text-left shrink-0">
                <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${STATUS_BADGE[o.status] || ""}`}>
                  {STATUS_LABEL[o.status] || o.status}
                </span>
              </div>

            </div>
            <div className="px-3 pb-3 pt-1">
              <OrderProgress status={o.status} history={(o as any).order_status_history} size="sm" />
            </div>
            <div className="border-t bg-muted/30 px-4 py-2 flex items-center justify-between">
              {(o.status === "pending" || o.status === "reviewing") ? (
                <button
                  type="button"
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); reorder(o); }}
                  className="text-xs font-bold text-primary flex items-center gap-1 hover:underline"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> تعديل وإعادة إرسال
                </button>
              ) : (
                <span className="text-[11px] text-muted-foreground">لا يمكن التعديل بعد تأكيد الطلب</span>
              )}
              <span className="text-xs font-semibold text-primary flex items-center gap-1 group-hover:translate-x-[-2px] transition">
                عرض التفاصيل <ChevronLeft className="w-3.5 h-3.5" />
              </span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
