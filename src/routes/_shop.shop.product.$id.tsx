import { createFileRoute, useParams, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/hooks/use-cart";
import { useState } from "react";
import { toast } from "sonner";
import { Package, Minus, Plus, ShoppingCart } from "lucide-react";
import { useVisibility } from "@/lib/visibility";
import { useLowStockSettings, getStockStatus } from "@/lib/stock-status";

export const Route = createFileRoute("/_shop/shop/product/$id")({
  component: ProductDetail,
});

function ProductDetail() {
  const { id } = useParams({ from: "/_shop/shop/product/$id" });
  const { add } = useCart();
  const nav = useNavigate();
  const [qty, setQty] = useState(1);
  const visibility = useVisibility();
  const lowStock = useLowStockSettings();

  const { data: p, isLoading } = useQuery({
    queryKey: ["product", id],
    queryFn: async () => (await supabase
      .from("products")
      .select("id,name,sku,barcode,description,image_url,stock,unit,is_customer_visible,product_prices(price),categories(name)")
      .eq("id", id).maybeSingle()).data as any,
  });

  if (isLoading) return <div className="text-center py-10 text-muted-foreground">جارٍ التحميل...</div>;
  if (!p) return <div className="text-center py-10">المنتج غير موجود</div>;
  const hiddenByRules =
    (visibility.use_min_stock && Number(p.stock ?? 0) < visibility.min_stock) ||
    (visibility.use_whitelist && !p.is_customer_visible);
  if (hiddenByRules) return <div className="text-center py-10 text-muted-foreground">المنتج غير متاح حالياً</div>;

  // Internal pricing only — never displayed to the customer.
  const price = p.product_prices?.[0]?.price ?? 0;
  const status = getStockStatus(p as any, lowStock);

  const addToCart = () => {
    if (p.stock <= 0) return toast.error("المنتج غير متوفر");
    add({ productId: p.id, sku: p.sku, barcode: p.barcode, name: p.name, price, image: p.image_url, unit: p.unit || "قطعة" }, qty);
    toast.success("تمت الإضافة للطلب");
  };

  return (
    <div className="space-y-4">
      <div className="bg-card rounded-2xl overflow-hidden border shadow-card">
        <div className="aspect-square bg-muted">
          {p.image_url ? <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" /> :
            <div className="w-full h-full flex items-center justify-center"><Package className="w-16 h-16 text-muted-foreground" /></div>}
        </div>
        <div className="p-5 space-y-3">
          {p.categories?.name && <div className="inline-block text-xs bg-accent text-accent-foreground px-2 py-0.5 rounded-full">{p.categories.name}</div>}
          <h1 className="text-2xl font-extrabold">{p.name}</h1>
          {p.description && <p className="text-muted-foreground text-sm leading-relaxed">{p.description}</p>}
          <div className="flex items-baseline justify-between border-t pt-3">
            <div>
              <div className="text-sm font-bold">الوحدة: {p.unit || "قطعة"}</div>
              <div className="text-xs text-muted-foreground">تُحتسب الأسعار تلقائياً عند اعتماد الطلب</div>
            </div>
            <span className={`text-xs font-bold px-2.5 py-1 rounded-full ring-1 ${status.cls}`}>{status.label}</span>
          </div>
          <div className="flex items-center gap-3 pt-2">
            <div className="flex items-center border rounded-lg overflow-hidden">
              <button onClick={() => setQty(Math.max(1, qty - 1))} className="p-2 hover:bg-muted"><Minus className="w-4 h-4" /></button>
              <input type="number" value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value)))} className="w-14 text-center bg-transparent focus:outline-none" />
              <button onClick={() => setQty(qty + 1)} className="p-2 hover:bg-muted"><Plus className="w-4 h-4" /></button>
            </div>
            <button onClick={addToCart} disabled={p.stock <= 0} className="flex-1 h-11 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
              <ShoppingCart className="w-4 h-4" /> أضف للطلب
            </button>
          </div>
          <button onClick={() => nav({ to: "/shop/cart" })} className="w-full h-10 border border-primary text-primary rounded-lg font-semibold hover:bg-primary/10">
            الذهاب للطلب
          </button>
        </div>
      </div>
    </div>
  );
}
