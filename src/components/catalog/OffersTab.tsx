/**
 * جزء من صفحة إدارة الأصناف — قُسِّمت في المرحلة السادسة (بند 6).
 * السلوك والمسار والمعاملات كما هي تمامًا؛ التقسيم عرضي/تنظيمي فقط.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { productsRepo, categoriesRepo, describeError } from "@/lib/data";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Plus, Trash2, X, Upload, Image as ImageIcon, AlertTriangle,
  Download, Save, Search, RefreshCw, Filter, CheckSquare, Square,
  Package, DollarSign, Tags, Megaphone, Pencil,
} from "lucide-react";
import { ALL_TIERS, TIER_LABEL } from "@/lib/tiers";
import type { Tier } from "@/hooks/use-auth";
import { logAudit } from "@/lib/audit";
import Countdown from "@/components/Countdown";
import { optimizeImage } from "@/lib/image-optimize";
import { runImportJob } from "@/lib/import-upsert";
/* ============================ OFFERS TAB ============================ */

export function OffersTab() {
  const qc = useQueryClient();
  const { data: items, refetch, isFetching } = useQuery({
    queryKey: ["offer-items-admin"],
    queryFn: async () => (await (supabase as any).from("offer_items").select("id,label,price,expires_at,created_at,product_id").order("created_at", { ascending: false })).data ?? [],
  });
  const { data: products } = useQuery({
    queryKey: ["products-lite"],
    queryFn: () => productsRepo.list({ activeOnly: true, select: "id,name,product_prices(tier,price)" }),
  });

  const [addOpen, setAddOpen] = useState(false);
  const [selProduct, setSelProduct] = useState<string>("");
  const [customLabel, setCustomLabel] = useState("");
  const [price, setPrice] = useState<string>("");
  const [hours, setHours] = useState<string>("24");

  const add = async () => {
    let label = customLabel.trim();
    let product_id: string | null = null;
    if (selProduct) {
      const p = (products ?? []).find((x: any) => x.id === selProduct);
      if (p) { label = label || p.name; product_id = p.id; }
    }
    if (!label) return toast.error("أدخل نصاً أو اختر منتجاً");
    const priceNum = price.trim() === "" ? null : Number(price);
    const hrs = hours.trim() === "" ? null : Number(hours);
    const expires_at = hrs && hrs > 0 ? new Date(Date.now() + hrs * 3600 * 1000).toISOString() : null;
    const { error } = await (supabase as any).from("offer_items").insert({ product_id, label, price: priceNum, expires_at });
    if (error) return toast.error(error.message);
    toast.success("تمت الإضافة");
    setAddOpen(false); setCustomLabel(""); setSelProduct(""); setPrice(""); setHours("24");
    qc.invalidateQueries({ queryKey: ["offer-items-admin"] });
    qc.invalidateQueries({ queryKey: ["public-settings"] });
  };

  const remove = async (id: string) => {
    if (!confirm("حذف العنصر؟")) return;
    await (supabase as any).from("offer_items").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["offer-items-admin"] });
    qc.invalidateQueries({ queryKey: ["public-settings"] });
  };
  const setDuration = async (id: string, current: string | null) => {
    const nowLocal = new Date();
    const def = current ? new Date(current) : new Date(nowLocal.getFullYear(), nowLocal.getMonth(), nowLocal.getDate(), 23, 59);
    const pad = (n: number) => n.toString().padStart(2, "0");
    const defStr = `${def.getFullYear()}-${pad(def.getMonth() + 1)}-${pad(def.getDate())}T${pad(def.getHours())}:${pad(def.getMinutes())}`;
    const input = window.prompt("تاريخ ووقت انتهاء العرض (فارغ = دائم):", defStr);
    if (input === null) return;
    let expires_at: string | null = null;
    if (input.trim() !== "") {
      const d = new Date(input);
      if (isNaN(d.getTime())) return toast.error("تاريخ غير صالح");
      expires_at = d.toISOString();
    }
    await (supabase as any).from("offer_items").update({ expires_at }).eq("id", id);
    qc.invalidateQueries({ queryKey: ["offer-items-admin"] });
    qc.invalidateQueries({ queryKey: ["public-settings"] });
    toast.success("تم التحديث");
  };
  const clearAll = async () => {
    if (!confirm("مسح كل عناصر شريط العرض؟")) return;
    await (supabase as any).from("offer_items").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    qc.invalidateQueries({ queryKey: ["offer-items-admin"] });
    qc.invalidateQueries({ queryKey: ["public-settings"] });
    toast.success("تم المسح");
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <p className="text-xs text-muted-foreground">إدارة عروض اليوم المتحركة في رأس تطبيق العميل مع عدّاد تنازلي.</p>
        <div className="flex gap-2">
          <button onClick={() => refetch()} className="h-9 px-3 rounded-lg border font-semibold text-sm flex items-center gap-1"><RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} /> تحديث</button>
          {(items?.length ?? 0) > 0 && <button onClick={clearAll} className="h-9 px-3 rounded-lg border border-destructive/40 text-destructive text-sm font-semibold">مسح الكل</button>}
          <button onClick={() => setAddOpen(!addOpen)} className="h-9 px-3 rounded-lg bg-primary text-primary-foreground font-semibold text-sm flex items-center gap-1"><Plus className="w-4 h-4" /> عرض جديد</button>
        </div>
      </div>

      {addOpen && (
        <div className="bg-card border rounded-xl p-3 space-y-2">
          <div className="grid md:grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-medium">اختر منتجاً (اختياري)</label>
              <select value={selProduct} onChange={(e) => setSelProduct(e.target.value)} className="w-full mt-1 h-10 rounded-lg border bg-background px-3">
                <option value="">— نص حر —</option>
                {(products ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium">نص العرض</label>
              <input value={customLabel} onChange={(e) => setCustomLabel(e.target.value)} placeholder={selProduct ? "اتركه فارغاً لاستخدام اسم المنتج" : "مثال: خصم 10% على الزيوت"} className="w-full mt-1 h-10 rounded-lg border bg-background px-3" />
            </div>
            <div>
              <label className="text-xs font-medium">السعر (اختياري)</label>
              <input type="number" step="0.01" value={price} onFocus={(e) => e.target.select()} onChange={(e) => setPrice(e.target.value)} className="w-full mt-1 h-10 rounded-lg border bg-background px-3" />
            </div>
            <div>
              <label className="text-xs font-medium">مدة العرض بالساعات</label>
              <input type="number" value={hours} onFocus={(e) => e.target.select()} onChange={(e) => setHours(e.target.value)} placeholder="اتركه فارغاً لعرض دائم" className="w-full mt-1 h-10 rounded-lg border bg-background px-3" />
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <button onClick={() => setAddOpen(false)} className="h-9 px-4 rounded-lg border text-sm">إلغاء</button>
            <button onClick={add} className="h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-bold">إضافة</button>
          </div>
        </div>
      )}

      <div className="bg-card border rounded-2xl divide-y">
        {(items ?? []).map((it: any) => {
          const exp = it.expires_at ? new Date(it.expires_at) : null;
          const isExpired = exp && exp.getTime() < Date.now();
          return (
            <div key={it.id} className={`p-3 flex items-center gap-2 ${isExpired ? "opacity-60" : ""}`}>
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{it.label}{it.price != null ? ` — ${it.price} ريال` : ""}</div>
                <div className="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap mt-0.5">
                  {exp ? (
                    isExpired ? <span className="text-destructive font-semibold">منتهي</span> : (
                      <>
                        <span>ينتهي: {exp.toLocaleString("ar")}</span>
                        <span className="bg-primary/10 text-primary rounded px-1.5 py-0.5 font-bold"><Countdown to={exp} /></span>
                      </>
                    )
                  ) : <span>بدون تاريخ انتهاء</span>}
                </div>
              </div>
              <button onClick={() => setDuration(it.id, it.expires_at)} className="text-xs px-3 h-9 rounded border font-semibold">ضبط الموعد</button>
              <button onClick={() => remove(it.id)} className="text-xs px-3 h-9 rounded text-destructive hover:bg-destructive/10"><Trash2 className="w-3 h-3" /></button>
            </div>
          );
        })}
        {!items?.length && <div className="p-8 text-center text-muted-foreground text-sm">لا توجد عروض</div>}
      </div>
    </div>
  );
}

