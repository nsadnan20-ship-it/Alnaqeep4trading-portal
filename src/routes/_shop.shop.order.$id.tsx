import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRealtime } from "@/lib/realtime/channel";
import { useAuth } from "@/hooks/use-auth";
import { ArrowRight, Package, Star, AlertTriangle, Wallet } from "lucide-react";

import { toast } from "sonner";
import { useEffect, useState } from "react";
import { OrderProgress, STATUS_LABEL, STATUS_BADGE } from "@/components/OrderProgress";

export const Route = createFileRoute("/_shop/shop/order/$id")({
  component: OrderInvoicePage,
});

function OrderInvoicePage() {
  const { id } = Route.useParams();
  const { profile } = useAuth();
  const qc = useQueryClient();

  const { data: order, isLoading } = useQuery({
    queryKey: ["order-invoice", id],
    queryFn: async () => (await supabase
      .from("orders")
      .select("id,order_number,order_code,status,total,notes,statement,items_modified,created_at,rating,feedback,order_items(product_id,product_name,product_name_snapshot,item_code,unit_snapshot,quantity,approved_quantity,unit_price,line_total,subtotal,products(unit,sku,barcode)),order_status_history(status,created_at,note)")
      .eq("id", id)
      .maybeSingle()).data,
  });

  // فتح الطلب يُعلّم تحديثات حالته كمقروءة (تختفي شارة «طلباتي»).
  useEffect(() => {
    (async () => {
      await supabase.from("notifications").update({ read_at: new Date().toISOString() })
        .eq("order_id", id).is("read_at", null);
      qc.invalidateQueries({ queryKey: ["order-updates"] });
      qc.invalidateQueries({ queryKey: ["order-updates-count"] });
    })();
  }, [id, qc]);

  // Realtime: update this order + timeline instantly
  useRealtime(`order-${id}`, [
    { table: "orders", filter: `id=eq.${id}` },
    { table: "order_status_history", filter: `order_id=eq.${id}` },
  ], () => {
    qc.invalidateQueries({ queryKey: ["order-invoice", id] });
  }, [id, qc]);


  if (isLoading) return <div className="text-center py-16 text-muted-foreground">جارٍ التحميل...</div>;
  if (!order) return <div className="text-center py-16 text-muted-foreground">الطلب غير موجود</div>;

  // بعد التأكيد تُعرض «الكمية المعتمدة» فقط بدلاً من الكمية المطلوبة.
  const isConfirmed = ["confirmed", "preparing", "out_for_delivery", "delivered"].includes(order.status as string);

  // العرض يعتمد لقطة السطر المثبَّتة وقت الإنشاء لا قائمة الأسعار الحالية.
  const items = (order.order_items || []).map((it: any) => ({
    sku: it.item_code ?? it.products?.sku,
    barcode: it.products?.barcode,
    productId: it.product_id,
    name: it.product_name_snapshot ?? it.product_name,
    unit: it.unit_snapshot ?? it.products?.unit ?? "قطعة",
    quantity: isConfirmed ? (it.approved_quantity ?? it.quantity) : it.quantity,
    price: Number(it.unit_price),
    lineTotal: Number(it.line_total ?? it.subtotal ?? 0),
  }));

  // إعادة الطلب للتعديل: آخر حدث «pending» يحمل ملاحظة إعادة.
  const returnedForEdit = (() => {
    if (order.status !== "pending") return null;
    const h = [...((order as any).order_status_history ?? [])]
      .filter((x: any) => x.status === "pending" && String(x.note || "").includes("إعادة للتعديل"))
      .sort((a: any, b: any) => +new Date(b.created_at) - +new Date(a.created_at))[0];
    if (!h) return null;
    const note = String(h.note).split("—")[1]?.trim() || null;
    return { note };
  })();



  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link to="/shop/orders" className="text-sm text-primary flex items-center gap-1 hover:underline">
          <ArrowRight className="w-4 h-4" /> رجوع للطلبات
        </Link>
      </div>

      {/* Progress Tracker */}
      <div className="bg-card border rounded-2xl p-4 shadow-card">
        <div className="flex items-center justify-between mb-3">
          <div className="font-bold">متابعة الطلب</div>
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${STATUS_BADGE[order.status] || ""}`}>
            {STATUS_LABEL[order.status] || order.status}
          </span>
        </div>
        <OrderProgress status={order.status} history={(order as any).order_status_history} />
      </div>

      {/* Invoice */}
      <div className="bg-card border rounded-2xl overflow-hidden shadow-card">
        <div className="p-4 bg-hero-gradient text-primary-foreground">
          <div className="font-extrabold text-lg">فاتورة الطلب {order.order_code || `#${order.order_number}`}</div>
          <div className="text-xs opacity-90">بوابة العامري لتجارة المواد الغذائية</div>
        </div>
        <div className="p-4 text-sm space-y-1 border-b">
          <div><span className="font-bold">العميل:</span> {profile?.full_name}</div>
          {profile?.customer_code && <div><span className="font-bold">رقم العميل:</span> <span dir="ltr">{profile.customer_code}</span></div>}
          {profile?.shop_name && <div><span className="font-bold">المحل:</span> {profile.shop_name}</div>}
          <div><span className="font-bold">الهاتف:</span> <span dir="ltr">{profile?.phone}</span></div>
          <div><span className="font-bold">التاريخ:</span> {new Date(order.created_at).toLocaleString("ar")}</div>
          <div><span className="font-bold">البيان:</span> {(order as any).statement || `طلب ${order.order_code || `#${order.order_number}`} — ${profile?.full_name ?? ""}`}</div>
        </div>

        {returnedForEdit && (
          <div className="mx-4 mt-4 rounded-xl border-2 border-amber-500 bg-amber-50 p-3 text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-sm leading-6">
              <div className="font-extrabold">تم إرجاع الطلب للتعديل من الإدارة</div>
              {returnedForEdit.note && <div className="mt-0.5">{returnedForEdit.note}</div>}
            </div>
          </div>
        )}
        {(order as any).items_modified && (
          <div className="mx-4 mt-4 rounded-xl border-2 border-teal-400 bg-teal-50 p-3 text-teal-900 flex items-start gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="font-extrabold text-sm leading-6">
              تنبيه: تم تعديل الأصناف/الكميات بحسب الكميات المتوفرة. يُرجى مراجعة الكميات المعتمدة أدناه.
            </div>
          </div>
        )}
        <div className="p-4">
          {items.length === 0 ? (
            <div className="text-center py-6 text-muted-foreground text-sm flex flex-col items-center gap-2">
              <Package className="w-10 h-10" />
              لا توجد أصناف
            </div>
          ) : (
            <>
              <table className="w-full border border-primary/20 text-sm rounded-lg overflow-hidden">
                <thead className="bg-primary text-primary-foreground">
                  <tr>
                    <th className="p-2 text-right">الصنف</th>
                    <th className="p-2 w-20">الوحدة</th>
                    <th className="p-2 w-24">{isConfirmed ? "الكمية المعتمدة" : "الكمية"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {items.map((i, idx) => (
                    <tr key={idx} className={idx % 2 ? "bg-muted/30" : ""}>
                      <td className="p-2">{i.name}</td>
                      <td className="p-2 text-center">{i.unit}</td>
                      <td className="p-2 text-center font-semibold">{i.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {/* أسعار الوحدات والإجمالي الكلي مخفية دائمًا عن العميل في فواتير «طلباتي». */}
              <div className="mt-3 grid grid-cols-2 gap-2 text-center text-xs">
                <div className="rounded-lg bg-muted/50 p-2">
                  <div className="text-muted-foreground">عدد الأصناف</div>
                  <div className="font-extrabold text-base">{items.length}</div>
                </div>
                <div className="rounded-lg bg-muted/50 p-2">
                  <div className="text-muted-foreground">إجمالي الكميات</div>
                  <div className="font-extrabold text-base">{items.reduce((s, i) => s + Number(i.quantity || 0), 0)}</div>
                </div>
              </div>
            </>
          )}
          {order.notes && <div className="mt-3 p-2 bg-accent/20 rounded text-xs"><span className="font-bold">ملاحظات:</span> {order.notes}</div>}

          {isConfirmed && (
            <div className="mt-4 rounded-xl border-2 border-primary/40 bg-primary/5 p-3 flex items-start gap-2">
              <Wallet className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <div className="text-sm leading-6">
                <div className="font-extrabold text-primary">تم اعتماد طلبك من الإدارة</div>
                يُرجى إرسال المبلغ لإتمام الاعتماد النهائي وتحويل الطلب رسميًا إلى فاتورة بيع.
              </div>
            </div>
          )}
        </div>

      </div>

      {/* سجل حالات الطلب مخفي عن العميل — تُعرض مراحل المتابعة فقط أعلى الصفحة. */}


      <RatingBlock order={order} onSaved={() => qc.invalidateQueries({ queryKey: ["order-invoice", id] })} />
    </div>
  );
}

function RatingBlock({ order, onSaved }: { order: any; onSaved: () => void }) {
  const [rating, setRating] = useState<number>(order.rating ?? 0);
  const [feedback, setFeedback] = useState<string>(order.feedback ?? "");
  const [busy, setBusy] = useState(false);
  const saved = !!order.rating;

  const save = async () => {
    if (!rating) return toast.error("اختر تقييماً من 1 إلى 5");
    setBusy(true);
    const { error } = await supabase.from("orders").update({ rating, feedback: feedback.trim() || null, rated_at: new Date().toISOString() } as any).eq("id", order.id);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("شكراً لتقييمك");
    onSaved();
  };

  return (
    <div className="bg-card border rounded-2xl p-4">
      <div className="text-sm font-bold mb-2">استطلاع رأي / تقييم الطلب</div>
      <div className="flex items-center gap-1 mb-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" onClick={() => !saved && setRating(n)} disabled={saved} title={`${n}`}>
            <Star className={`w-6 h-6 ${n <= rating ? "fill-gold text-gold" : "text-muted-foreground"}`} />
          </button>
        ))}
        {saved && <span className="text-xs text-muted-foreground mr-2">تم الإرسال</span>}
      </div>
      <textarea
        disabled={saved}
        value={feedback}
        onChange={(e) => setFeedback(e.target.value)}
        placeholder="ملاحظاتك على الطلب (اختياري)"
        className="w-full min-h-16 rounded-lg border bg-background p-2 text-sm disabled:opacity-70"
      />
      {!saved && (
        <button disabled={busy} onClick={save} className="mt-2 h-9 px-4 rounded-lg bg-primary text-primary-foreground font-semibold text-sm disabled:opacity-60">
          {busy ? "..." : "إرسال التقييم"}
        </button>
      )}
    </div>
  );
}
