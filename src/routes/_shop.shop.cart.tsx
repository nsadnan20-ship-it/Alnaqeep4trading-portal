import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCart } from "@/hooks/use-cart";
import { useAuth } from "@/hooks/use-auth";
import { Minus, Plus, Trash2, Package, Eye, X, ShieldCheck, Send } from "lucide-react";

import { useState } from "react";
import { useDraft } from "@/lib/offline/use-draft";
import { enqueue } from "@/lib/offline/sync-queue";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const Route = createFileRoute("/_shop/shop/cart")({
  component: CartPage,
});

/** بصمة ثابتة لمحتوى السلة تُستخدم كمفتاح عدم تكرار. */
async function hashRequest(input: unknown): Promise<string> {
  const text = JSON.stringify(input);
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}

function CartPage() {
  const { items, update, remove, clear } = useCart();
  const { profile, user } = useAuth();
  const nav = useNavigate();
  const [notes, setNotes, resetNotes] = useDraft<string>("cart-notes", "");
  const [busy, setBusy] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const totalQty = items.reduce((s, i) => s + Number(i.quantity || 0), 0);

  const checkout = async () => {
    if (!user || !profile) return;
    if (!items.length) return toast.error("الطلب فارغ");
    setBusy(true);
    try {
      // Atomic order creation (Transaction + server-side pricing + duplicate rate-limit)
      const payload = items.map((i) => ({ product_id: i.productId, quantity: i.quantity }));

      const opId = `order:${user.id}:${Date.now()}`;

      if (!navigator.onLine) {
        // محفوظ على الجهاز — لا يُعرض نجاح الطلب قبل تأكيد الخادم.
        enqueue({
          id: opId,
          type: "order.create",
          label: `طلب جديد (${items.length} صنف)`,
          payload: { items: payload, notes: notes.trim() || null, createdAt: Date.now() },
        });
        clear();
        resetNotes();
        setShowConfirm(false);
        toast.info("غير متصل — تم حفظ طلبك على الجهاز وسيُرسَل تلقائيًا عند عودة الاتصال");
        setBusy(false);
        return;
      }

      // بروتوكول عدم التكرار (Idempotency): نفس السلة لا تُنشئ طلبين
      // حتى لو تكرر الضغط أو أُعيد الإرسال بعد انقطاع الشبكة.
      const requestHash = await hashRequest({ items: payload, notes: notes.trim() });
      const idempotencyKey = `order:${user.id}:${requestHash}`;
      const { data: idem } = await supabase.rpc("idempotency_begin" as any, {
        _key: idempotencyKey,
        _hash: requestHash,
        _operation: "order_create",
        _ttl_minutes: 60,
      } as any);
      const idemState = (idem as { state?: string } | null)?.state;
      if (idemState === "replay" || idemState === "in_progress") {
        clear();
        resetNotes();
        setShowConfirm(false);
        toast.info("تم إرسال هذا الطلب مسبقًا — لن يتكرر");
        nav({ to: "/shop/orders" });
        setBusy(false);
        return;
      }

      const { data: rpcData, error: rpcErr } = await supabase.rpc("create_order", {
        _items: payload as any,
        _notes: notes.trim() || undefined,
      });
      if (rpcErr) {
        await supabase.rpc("idempotency_fail" as any, { _key: idempotencyKey, _operation: "order_create" } as any);
        const m = rpcErr.message || "";
        if (m.includes("duplicate_order_rate_limit")) throw new Error("تم إرسال عدة طلبات قريبة — انتظر قليلاً");
        if (m.includes("account_not_approved")) throw new Error("حسابك قيد المراجعة");
        if (m.includes("product_unavailable")) throw new Error("منتج غير متوفر حالياً");
        throw rpcErr;
      }
      const result = Array.isArray(rpcData) ? rpcData[0] : rpcData;
      const orderCode = result?.order_code;
      await supabase.rpc("idempotency_complete" as any, {
        _key: idempotencyKey,
        _operation: "order_create",
        _reference: String(orderCode ?? ""),
      } as any);

      clear();
      resetNotes();
      setShowConfirm(false);
      toast.success(`تم إرسال الطلب ${orderCode ?? ""} — بانتظار اعتماد الإدارة`);
      nav({ to: "/shop/orders" });
    } catch (e: any) {
      console.error(e);
      const networkFail = !navigator.onLine || /fetch|network|Failed to fetch|timeout/i.test(e?.message ?? "");
      if (networkFail) {
        enqueue({
          type: "order.create",
          label: `طلب جديد (${items.length} صنف)`,
          payload: { items: items.map((i) => ({ product_id: i.productId, quantity: i.quantity })), notes: notes.trim() || null, createdAt: Date.now() },
        });
        clear();
        resetNotes();
        setShowConfirm(false);
        toast.info("تعذّر الوصول للخادم — تم حفظ طلبك وسيُستكمل تلقائيًا عند عودة الاتصال");
      } else {
        toast.error(e.message || "فشل إرسال الطلب");
      }
    } finally {
      setBusy(false);
    }
  };

  if (!items.length) {
    return (
      <div className="text-center py-16 space-y-4">
        <Package className="w-16 h-16 text-muted-foreground mx-auto" />
        <p className="text-muted-foreground">الطلب فارغ</p>
        <Link to="/shop" className="inline-block bg-primary text-primary-foreground px-6 py-2 rounded-lg font-semibold">تصفح المنتجات</Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold">الطلب</h2>
      <div className="space-y-2">
        {items.map((i) => (
          <div key={i.productId} className="bg-card border rounded-xl p-3 flex gap-3">
            <div className="w-16 h-16 shrink-0 bg-muted rounded-lg overflow-hidden">
              {i.image ? <img src={i.image} alt={i.name} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center"><Package className="w-6 h-6 text-muted-foreground" /></div>}
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-sm truncate">{i.name}</div>
              <div className="text-xs text-muted-foreground">الوحدة: {i.unit}</div>
              <div className="flex items-center justify-between mt-2">
                <div className="flex items-center border rounded-lg overflow-hidden">
                  <button onClick={() => update(i.productId, i.quantity - 1)} className="p-1.5 hover:bg-muted"><Minus className="w-3 h-3" /></button>
                  <span className="w-10 text-center text-sm">{i.quantity}</span>
                  <button onClick={() => update(i.productId, i.quantity + 1)} className="p-1.5 hover:bg-muted"><Plus className="w-3 h-3" /></button>
                </div>
                <button onClick={() => remove(i.productId)} className="p-1.5 text-destructive hover:bg-destructive/10 rounded"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظات (اختياري)" className="w-full min-h-20 rounded-xl border bg-card p-3 focus:outline-none focus:ring-2 focus:ring-ring" />

      <div className="sticky bottom-16 bg-card border rounded-2xl p-4 shadow-card space-y-3">
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2">
            <span className="text-muted-foreground">عدد الأصناف</span>
            <span className="font-extrabold">{items.length}</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2">
            <span className="text-muted-foreground">إجمالي الكميات</span>
            <span className="font-extrabold">{totalQty}</span>
          </div>
        </div>
        {/* الأسعار مخفية تمامًا عن العميل في كل المراحل */}

        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setShowPreview(true)} className="h-12 border-2 border-primary text-primary rounded-lg font-bold hover:bg-primary/5 flex items-center justify-center gap-2">
            <Eye className="w-4 h-4" /> مراجعة الطلب
          </button>
          <button disabled={busy} onClick={() => setShowConfirm(true)} className="h-12 bg-primary text-primary-foreground rounded-lg font-bold hover:bg-primary/90 disabled:opacity-60 flex items-center justify-center gap-2">
            <Send className="w-4 h-4" /> إرسال الطلب
          </button>
        </div>
      </div>

      {showPreview && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setShowPreview(false)}>
          <div className="bg-card rounded-2xl w-full max-w-lg max-h-[90vh] overflow-auto shadow-card" onClick={(e) => e.stopPropagation()} dir="rtl">
            <div className="p-4 border-b flex items-center justify-between bg-hero-gradient text-primary-foreground rounded-t-2xl">
              <div>
                <div className="font-extrabold text-lg">مراجعة الطلب قبل الإرسال</div>
                <div className="text-xs opacity-90">بوابة العامري لتجارة المواد الغذائية</div>
              </div>
              <button onClick={() => setShowPreview(false)} className="p-1 rounded hover:bg-white/20"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4 text-sm space-y-1">
              <div><span className="font-bold">العميل:</span> {profile?.full_name}</div>
              {profile?.shop_name && <div><span className="font-bold">المحل:</span> {profile.shop_name}</div>}
              <div><span className="font-bold">الهاتف:</span> <span dir="ltr">{profile?.phone}</span></div>
              <div><span className="font-bold">التاريخ:</span> {new Date().toLocaleString("ar")}</div>
            </div>
            <div className="px-4 pb-4">
              <table className="w-full border border-primary/20 text-sm rounded-lg overflow-hidden">
                <thead className="bg-primary text-primary-foreground">
                  <tr>
                    <th className="p-2 text-right">الصنف</th>
                    <th className="p-2 w-20">الوحدة</th>
                    <th className="p-2 w-16">الكمية</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {items.map((i, idx) => (
                    <tr key={i.productId} className={idx % 2 ? "bg-muted/30" : ""}>
                      <td className="p-2">{i.name}</td>
                      <td className="p-2 text-center">{i.unit}</td>
                      <td className="p-2 text-center font-semibold">{i.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-3 grid grid-cols-2 gap-2 text-center text-xs">
                <div className="rounded-lg bg-muted/50 p-2">
                  <div className="text-muted-foreground">عدد الأصناف</div>
                  <div className="font-extrabold text-base">{items.length}</div>
                </div>
                <div className="rounded-lg bg-muted/50 p-2">
                  <div className="text-muted-foreground">إجمالي الكميات</div>
                  <div className="font-extrabold text-base">{totalQty}</div>
                </div>
              </div>


              {notes && <div className="mt-3 p-2 bg-accent/20 rounded text-xs"><span className="font-bold">ملاحظات:</span> {notes}</div>}
              <button onClick={() => { setShowPreview(false); setShowConfirm(true); }} className="w-full mt-4 h-11 bg-primary text-primary-foreground rounded-lg font-bold">
                إرسال الطلب
              </button>
            </div>
          </div>
        </div>
      )}

      {showConfirm && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => !busy && setShowConfirm(false)}>
          <div className="bg-card rounded-2xl w-full max-w-md shadow-card overflow-hidden" onClick={(e) => e.stopPropagation()} dir="rtl">
            <div className="p-4 flex items-center gap-2 bg-hero-gradient text-primary-foreground">
              <ShieldCheck className="w-5 h-5" />
              <div className="font-extrabold">تأكيد إرسال الطلب</div>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-sm leading-relaxed">
                سيتم إرسال الطلب إلى الإدارة لمراجعته واعتماده قبل التنفيذ، ولن يبدأ تنفيذ الطلب إلا بعد موافقة الإدارة.
                هل أنت متأكد من إرسال الطلب؟
              </p>
              <div className="grid grid-cols-2 gap-2 text-center text-xs">
                <div className="rounded-lg bg-muted/50 p-2">
                  <div className="text-muted-foreground">الأصناف</div>
                  <div className="font-extrabold text-base">{items.length}</div>
                </div>
                <div className="rounded-lg bg-muted/50 p-2">
                  <div className="text-muted-foreground">الكميات</div>
                  <div className="font-extrabold text-base">{totalQty}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button disabled={busy} onClick={() => setShowConfirm(false)} className="h-11 rounded-lg border-2 border-primary text-primary font-bold disabled:opacity-60">
                  العودة للتعديل
                </button>
                <button disabled={busy} onClick={checkout} className="h-11 rounded-lg bg-primary text-primary-foreground font-bold disabled:opacity-60">
                  {busy ? "جارٍ الإرسال..." : "إرسال الطلب"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
