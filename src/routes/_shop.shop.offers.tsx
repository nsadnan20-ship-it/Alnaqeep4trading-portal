import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Flame } from "lucide-react";
import { useVisibility, filterVisible } from "@/lib/visibility";
import { ProductCard, type ProductRow } from "@/routes/_shop.shop.index";

export const Route = createFileRoute("/_shop/shop/offers")({
  head: () => ({
    meta: [
      { title: "العروض والأصناف المميزة | بوابة العامري" },
      { name: "description", content: "أحدث العروض والأصناف المميزة المختارة من إدارة بوابة العامري لتجارة المواد الغذائية." },
      { property: "og:title", content: "العروض والأصناف المميزة | بوابة العامري" },
      { property: "og:description", content: "تصفّح الأصناف المميزة وأضفها لطلبك مباشرة." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OffersPage,
});

function OffersPage() {
  const visibility = useVisibility();

  const { data: products, isLoading } = useQuery({
    queryKey: ["featured-products", visibility],
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("id,name,sku,barcode,image_url,stock,unit,is_featured,category_id,is_customer_visible,product_prices(price)")
        .eq("is_active", true)
        .eq("is_featured", true)
        .is("deleted_at", null)
        .order("sku", { ascending: true, nullsFirst: false })
        .limit(300);
      return filterVisible((data as ProductRow[]) ?? [], visibility);
    },
  });

  return (
    <div className="space-y-4 animate-float-up">
      <section className="relative overflow-hidden rounded-3xl bg-gold-gradient text-primary shadow-soft p-5">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center shadow-soft">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold leading-tight">العروض والأصناف المميزة</h1>
            <p className="text-xs font-semibold opacity-80">مختارة من الإدارة خصيصًا لك</p>
          </div>
        </div>
      </section>

      {isLoading && <p className="text-center text-muted-foreground py-8 text-sm">جارٍ التحميل...</p>}

      {!isLoading && (products?.length ?? 0) === 0 && (
        <p className="text-center text-muted-foreground py-10 text-sm">لا توجد عروض حالياً</p>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
        {(products ?? []).map((p) => <ProductCard key={p.id} p={p} />)}
      </div>
    </div>
  );
}
