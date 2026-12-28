import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { guardSensitive } from "@/lib/offline/guards";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRealtime } from "@/lib/realtime/channel";
import { formatMoney } from "@/lib/tiers";
import { downloadOrderExcel, downloadOnyxProExcel } from "@/lib/order-excel";
import { Download, ArrowRight, Package, Printer, MessageCircle, FileSpreadsheet, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useEffect } from "react";
import { OrderProgress, STATUS_LABEL, STATUS_BADGE, ORDER_STAGES } from "@/components/OrderProgress";
import { logAudit } from "@/lib/audit";

// ثلاث مراحل موحّدة + الإلغاء
const STATUSES = ["pending", "reviewing", "confirmed", "cancelled"] as const;


export const Route = createFileRoute("/admin/order/$id")({
  component: AdminOrderDetail,
});

function AdminOrderDetail() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const nav = useNavigate();

  const { data: order, isLoading } = useQuery({
    queryKey: ["admin-order", id],
    queryFn: async () => (await supabase
      .from("orders")
      .select("id,order_number,order_code,status,total,notes,created_at,received_at,admin_read_at,tier,user_id,profiles!orders_user_id_profiles_fkey(full_name,shop_name,phone,customer_code),order_items(id,product_id,product_name,product_name_snapshot,item_code,unit_snapshot,quantity,approved_quantity,unit_price,discount_snapshot,tax_snapshot,line_total,subtotal,products(unit,sku,barcode,category_id,categories(sort_order,parent_id))),order_status_history(status,created_at,note)")
      .eq("id", id)
      .maybeSingle()).data,
  });

  // تسجيل وقت قراءة الطلب عند فتحه (تمييز غير المقروء في اللوحة)
  useEffect(() => {
    if (!order || (order as any).admin_read_at) return;
    (async () => {
      const { data: userRes } = await supabase.auth.getUser();
      await supabase
        .from("orders")
        .update({ admin_read_at: new Date().toISOString(), admin_read_by: userRes?.user?.id ?? null } as any)
        .eq("id", id);
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
      qc.invalidateQueries({ queryKey: ["admin-new-orders"] });
    })();
  }, [order, id, qc]);

  useRealtime(`admin-order-${id}`, [
    { table: "orders", filter: `id=eq.${id}` },
    { table: "order_status_history", filter: `order_id=eq.${id}` },
  ], () => {
    qc.invalidateQueries({ queryKey: ["admin-order", id] });
  }, [id, qc]);

  // المرحلة الأولى: تُسجَّل «تم استلام الطلب» عند فتح الإدارة للطلب لأول مرة.
  useEffect(() => {
    const o: any = order;
    if (!o || o.status !== "pending") return;
    const seen = (o.order_status_history ?? []).some((h: any) => h.status === "pending");
    if (seen) return;
    void supabase
      .from("order_status_history")
      .insert({ order_id: o.id, status: "pending" as any, note: "تم استلام الطلب" } as any)
      .then(() => qc.invalidateQueries({ queryKey: ["admin-order", id] }));
  }, [order, id, qc]);


  if (isLoading) return <div className="text-center py-16 text-muted-foreground">جارٍ التحميل...</div>;
  if (!order) return <div className="text-center py-16 text-muted-foreground">الطلب غير موجود</div>;

  const o: any = order;
  // الكمية المعتمدة هي المرجع النهائي؛ إن لم تُحدد بعد فهي مساوية للكمية المطلوبة.
  const items = (o.order_items || []).map((it: any) => ({
    id: it.id,
    sku: it.item_code ?? it.products?.sku, barcode: it.products?.barcode, productId: it.product_id,
    name: it.product_name_snapshot ?? it.product_name, unit: it.unit_snapshot ?? it.products?.unit ?? "قطعة",
    requested: it.quantity,
    approved: it.approved_quantity ?? it.quantity,
    quantity: it.approved_quantity ?? it.quantity,
    price: Number(it.unit_price),
    lineTotal: Number(it.line_total ?? it.subtotal ?? 0),
    categoryCode: it.products?.categories?.sort_order != null ? String(it.products.categories.sort_order) : "",
  }));

  const approvedTotal = items.reduce((s: number, i: any) => s + i.price * i.approved, 0);

  /** تعديل الكمية المعتمدة لصنف — متاح للإدارة قبل التأكيد النهائي. */
  const setApproved = async (itemId: string, value: number) => {
    const qty = Math.max(0, Math.floor(Number(value) || 0));
    const { error } = await supabase
      .from("order_items")
      .update({ approved_quantity: qty } as any)
      .eq("id", itemId);
    if (error) return toast.error(error.message);
    await logAudit("order_item_approved_qty", "order", o.id, { itemId, qty });
    qc.invalidateQueries({ queryKey: ["admin-order", id] });
  };

  /** سعر مخصّص لهذا الطلب فقط — لا يمسّ تسعيرة الأصناف المعتمدة في النظام. */
  const setItemPrice = async (itemId: string, value: number) => {
    const price = Math.max(0, Number(value) || 0);
    const { error } = await supabase
      .from("order_items")
      .update({ unit_price: price } as any)
      .eq("id", itemId);
    if (error) return toast.error(error.message);
    await logAudit("order_item_price_override", "order", o.id, { itemId, price });
    toast.success("تم تعديل سعر الصنف داخل هذا الطلب فقط");
    qc.invalidateQueries({ queryKey: ["admin-order", id] });
  };

  /** حذف صنف من الطلب — يُنبَّه العميل تلقائيًا أسفل الفاتورة. */
  const removeItem = async (itemId: string, name: string) => {
    if (!window.confirm(`حذف الصنف «${name}» من الطلب؟`)) return;
    const { error } = await supabase.from("order_items").delete().eq("id", itemId);
    if (error) return toast.error(error.message);
    await logAudit("order_item_deleted", "order", o.id, { itemId, name });
    toast.success("تم حذف الصنف من الطلب");
    qc.invalidateQueries({ queryKey: ["admin-order", id] });
  };

  /** الانتقال لخلية الكمية المعتمدة في السطر التالي (Enter أو انتهاء التحرير). */
  const focusNextQty = (idx: number) => {
    const next = document.querySelector<HTMLInputElement>(`[data-approved-qty="${idx + 1}"]`);
    next?.focus();
    next?.select();
  };



  const timeline = [...(o.order_status_history ?? [])].sort(
    (a: any, b: any) => +new Date(a.created_at) - +new Date(b.created_at),
  );

  const download = () => {
    // تصدير الإدارة يتضمن الأسعار والإجماليات (تصدير العميل بدون أسعار).
    downloadOrderExcel(items, {
      orderCode: o.order_code || `ORD-${o.order_number}`,
      fullName: o.profiles?.full_name || "-",
      customerCode: o.profiles?.customer_code || null,
      statement: o.statement || null,
      shopName: o.profiles?.shop_name,
      phone: o.profiles?.phone,
      createdAt: o.created_at,
      total: Number(o.total),
    }, { withPrices: true });
  };


  const downloadOnyx = () => {
    downloadOnyxProExcel(items, {
      orderCode: o.order_code || `ORD-${o.order_number}`,
      fullName: o.profiles?.full_name || "-",
      customerCode: o.profiles?.customer_code || null,
      statement: o.statement || null,
      shopName: o.profiles?.shop_name,
      phone: o.profiles?.phone,
      createdAt: o.created_at,
      total: Number(o.total),
    });
    toast.success("تم تصدير ملف Onyx Pro");
  };

  const setStatus = async (status: string, extra?: Record<string, any>) => {
    const { error } = await supabase.from("orders").update({ status: status as any, ...(extra ?? {}) }).eq("id", o.id);
    if (error) return toast.error(error.message);
    await logAudit("status_change", "order", o.id, { status, ...(extra ?? {}) });
    toast.success("تم التحديث");
    qc.invalidateQueries({ queryKey: ["admin-order", id] });
    qc.invalidateQueries({ queryKey: ["admin-orders"] });
  };

  /** بدء مراجعة الطلب */

  const startReview = async () => {
    await setStatus("reviewing");
  };

  /** تأكيد الطلب — تُثبَّت الكميات المعتمدة ويُحدَّث الإجمالي وفقها */
  const approve = async () => {
    if (!guardSensitive("order.confirm")) return;
    if (!window.confirm("تأكيد هذا الطلب واعتماده نهائياً بالكميات المعتمدة؟")) return;
    for (const it of items) {
      await supabase.from("order_items").update({ approved_quantity: it.approved } as any).eq("id", it.id);
    }
    await setStatus("confirmed", { total: approvedTotal });
  };



  /** رفض الطلب — السبب إلزامي */
  const reject = async () => {
    const reason = window.prompt("سبب الرفض (إلزامي):")?.trim();
    if (!reason) return toast.error("سبب الرفض إلزامي");
    await setStatus("cancelled", { cancel_reason: reason });
  };

  /** إعادة الطلب للعميل للتعديل */
  const returnForEdit = async () => {
    const note = window.prompt("ملاحظة للعميل (اختياري):")?.trim() || null;
    const { error } = await supabase.from("orders").update({ status: "pending" as any }).eq("id", o.id);
    if (error) return toast.error(error.message);
    await supabase.from("notifications").insert({
      audience: "user",
      user_id: o.user_id,
      order_id: o.id,
      title: `تم إرجاع طلبك ${o.order_code || "#" + o.order_number} للتعديل`,
      body: note || "يرجى مراجعة الطلب وتعديله ثم إعادة إرساله.",
    } as any);
    await supabase.from("order_status_history").insert({
      order_id: o.id, status: "pending" as any, note: `إعادة للتعديل${note ? ` — ${note}` : ""}`,
    } as any);
    await logAudit("order_returned_for_edit", "order", o.id, { note });
    toast.success("تمت إعادة الطلب للعميل للتعديل");
    qc.invalidateQueries({ queryKey: ["admin-order", id] });
    qc.invalidateQueries({ queryKey: ["admin-orders"] });
  };

  const openWhatsapp = () => {
    const phone = (o.profiles?.phone || "").replace(/\D/g, "");
    if (!phone) return toast.error("لا يوجد رقم هاتف");
    const digits = phone.startsWith("967") ? phone : `967${phone}`;
    const msg = encodeURIComponent(`تحديث بشأن طلبك ${o.order_code || `#${o.order_number}`}\nالحالة: ${STATUS_LABEL[o.status] || o.status}\n\nبوابة العامري لتجارة المواد الغذائية`);
    window.location.href = `whatsapp://send?phone=${digits}&text=${msg}`;
  };

  return (
    <div className="space-y-4 print:space-y-2">
      <div className="flex items-center justify-between flex-wrap gap-2 print:hidden">
        <Link to="/admin/orders" className="text-sm text-primary flex items-center gap-1 hover:underline">
          <ArrowRight className="w-4 h-4" /> رجوع للطلبات
        </Link>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={() => window.print()} className="h-9 px-3 rounded-lg border font-semibold text-sm flex items-center gap-1">
            <Printer className="w-4 h-4" /> طباعة
          </button>
          <button onClick={openWhatsapp} className="h-9 px-3 rounded-lg bg-emerald-600 text-white font-semibold text-sm flex items-center gap-1">
            <MessageCircle className="w-4 h-4" /> واتساب
          </button>
          <button onClick={download} className="h-9 px-4 rounded-lg bg-primary text-primary-foreground font-bold text-sm flex items-center gap-2 hover:bg-primary/90">
            <Download className="w-4 h-4" /> تنزيل الطلب Excel
          </button>
          <button onClick={downloadOnyx} className="h-9 px-4 rounded-lg bg-amber-600 text-white font-bold text-sm flex items-center gap-2 hover:bg-amber-700">
            <FileSpreadsheet className="w-4 h-4" /> تصدير إلى Onyx Pro
          </button>
        </div>
      </div>

      <div className="bg-card border rounded-2xl p-4 shadow-card">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <div className="font-bold">متابعة الطلب</div>
          <div className="flex items-center gap-2">
            <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${STATUS_BADGE[o.status] || ""}`}>
              {STATUS_LABEL[o.status] || o.status}
            </span>
            <select value={o.status} onChange={(e) => setStatus(e.target.value)} className="h-9 rounded border bg-background px-2 text-sm print:hidden">
              {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </div>
        </div>
        <OrderProgress status={o.status} history={o.order_status_history} />

        {o.status !== "cancelled" && (
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
            {o.status === "pending" && (
              <button onClick={startReview} className="h-11 rounded-lg bg-sky-600 text-white font-bold text-sm">
                مراجعة الطلب
              </button>
            )}
            {o.status !== "confirmed" && (
              <button onClick={approve} className="h-11 rounded-lg bg-emerald-600 text-white font-bold text-sm">
                تأكيد الطلب
              </button>
            )}
            <button onClick={returnForEdit} className="h-11 rounded-lg border-2 border-primary text-primary font-bold text-sm">
              إعادة للتعديل
            </button>
            <button onClick={reject} className="h-11 rounded-lg border-2 border-destructive text-destructive font-bold text-sm">
              رفض الطلب
            </button>
          </div>
        )}


        {o.status === "cancelled" && o.cancel_reason && (
          <div className="mt-3 rounded-lg bg-destructive/10 text-destructive text-sm p-3">
            <span className="font-bold">سبب الرفض:</span> {o.cancel_reason}
          </div>
        )}
      </div>

      <div className="bg-card border rounded-2xl overflow-hidden shadow-card">
        <div className="p-4 bg-hero-gradient text-primary-foreground">
          <div className="font-extrabold text-lg">فاتورة الطلب {o.order_code || `#${o.order_number}`}</div>
          <div className="text-xs opacity-90">بوابة العامري لتجارة المواد الغذائية</div>
        </div>
        <div className="p-4 text-sm space-y-1 border-b">
          <div><span className="font-bold">العميل:</span> {o.profiles?.full_name || "-"}</div>
          {o.profiles?.shop_name && <div><span className="font-bold">المحل:</span> {o.profiles.shop_name}</div>}
          <div><span className="font-bold">الهاتف:</span> <span dir="ltr">{o.profiles?.phone || "-"}</span></div>
          <div><span className="font-bold">التاريخ:</span> {new Date(o.created_at).toLocaleString("ar")}</div>
        </div>
        <div className="p-4">
          {items.length === 0 ? (
            <div className="text-center py-6 text-muted-foreground text-sm flex flex-col items-center gap-2">
              <Package className="w-10 h-10" /> لا توجد أصناف
            </div>
          ) : (
            <table className="w-full border border-primary/20 text-sm rounded-lg overflow-hidden">
              <thead className="bg-primary text-primary-foreground">
                <tr>
                  <th className="p-2 text-right">الصنف</th>
                  <th className="p-2 w-16">الوحدة</th>
                  <th className="p-2 w-16">الكمية المطلوبة</th>
                  <th className="p-2 w-24">الكمية المعتمدة</th>
                  <th className="p-2 w-24">السعر</th>
                  <th className="p-2 w-24">الإجمالي</th>
                  <th className="p-2 w-12 print:hidden"></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {items.map((i: any, idx: number) => (
                  <tr key={i.id ?? idx} className={idx % 2 ? "bg-muted/30" : ""}>
                    <td className="p-2">{i.name}</td>
                    <td className="p-2 text-center text-muted-foreground">{i.unit}</td>
                    <td className="p-2 text-center">{i.requested}</td>
                    <td className="p-2 text-center">
                      {o.status === "confirmed" ? (
                        <span className="font-bold text-emerald-700">{i.approved}</span>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          data-approved-qty={idx}
                          defaultValue={i.approved}
                          onFocus={(e) => e.currentTarget.select()}
                          onKeyDown={(e) => {
                            if (e.key !== "Enter") return;
                            e.preventDefault();
                            const v = Number(e.currentTarget.value);
                            if (v !== i.approved) void setApproved(i.id, v);
                            focusNextQty(idx);
                          }}
                          onBlur={(e) => {
                            const v = Number(e.currentTarget.value);
                            if (v !== i.approved) void setApproved(i.id, v);
                          }}
                          className="h-9 w-20 rounded border bg-background text-center font-bold print:hidden"
                        />
                      )}
                      <span className="hidden print:inline font-bold">{i.approved}</span>
                    </td>
                    <td className="p-2 text-center">
                      {o.status === "confirmed" ? (
                        <span>{formatMoney(i.price)}</span>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          defaultValue={i.price}
                          title="سعر خاص بهذا الطلب فقط"
                          onFocus={(e) => e.currentTarget.select()}
                          onBlur={(e) => {
                            const v = Number(e.currentTarget.value);
                            if (v !== i.price) void setItemPrice(i.id, v);
                          }}
                          className="h-9 w-24 rounded border bg-background text-center font-semibold print:hidden"
                        />
                      )}
                      <span className="hidden print:inline">{formatMoney(i.price)}</span>
                    </td>
                    <td className="p-2 text-center font-semibold">{formatMoney(i.price * i.approved)}</td>
                    <td className="p-2 text-center print:hidden">
                      {o.status !== "confirmed" && (
                        <button
                          type="button"
                          onClick={() => removeItem(i.id, i.name)}
                          title="حذف الصنف من الطلب"
                          className="h-8 w-8 rounded-lg border border-destructive/40 text-destructive hover:bg-destructive/10 inline-flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-gold/20">
                  <td colSpan={5} className="p-2 font-bold text-left">الإجمالي الكلي</td>
                  <td className="p-2 text-center font-extrabold text-primary">
                    {formatMoney(o.status === "confirmed" ? Number(o.total) : approvedTotal)}
                  </td>
                  <td className="print:hidden" />
                </tr>
              </tfoot>
            </table>

          )}
          {o.notes && <div className="mt-3 p-2 bg-accent/20 rounded text-xs"><span className="font-bold">ملاحظات:</span> {o.notes}</div>}

        </div>
      </div>

      <div className="bg-card border rounded-2xl overflow-hidden shadow-card">
        <div className="p-4 border-b font-bold">سجل حالات الطلب</div>
        {timeline.length === 0 ? (
          <div className="p-4 text-sm text-muted-foreground">لا يوجد سجل بعد</div>
        ) : (
          <ol className="p-4 space-y-3">
            {timeline.map((t: any, idx: number) => {
              const stage = ORDER_STAGES.find((s) => s.key === t.status);
              const Icon = stage?.icon;
              const isCancel = t.status === "cancelled";
              return (
                <li key={idx} className="flex items-start gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${isCancel ? "bg-destructive/15 text-destructive" : "bg-primary/15 text-primary"}`}>
                    {Icon ? <Icon className="w-4 h-4" /> : <span className="w-2 h-2 rounded-full bg-current" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm">{STATUS_LABEL[t.status] || t.status}</div>
                    <div className="text-xs text-muted-foreground">{new Date(t.created_at).toLocaleString("ar")}</div>
                    {t.note && <div className="text-xs mt-0.5">{t.note}</div>}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
