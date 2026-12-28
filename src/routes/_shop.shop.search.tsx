import { createFileRoute, useSearch } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";
import { Search as SearchIcon } from "lucide-react";
import { ProductGrid } from "./_shop.shop.index";
import { useVisibility, filterVisible } from "@/lib/visibility";
import { z } from "zod";

const searchSchema = z.object({ cat: z.string().optional(), q: z.string().optional() });

export const Route = createFileRoute("/_shop/shop/search")({
  validateSearch: searchSchema,
  component: SearchPage,
});

function SearchPage() {
  const sp = useSearch({ from: "/_shop/shop/search" });
  const [q, setQ] = useState(sp.q ?? "");
  const [catId] = useState<string | undefined>(sp.cat);
  const visibility = useVisibility();



  const { data: products } = useQuery({
    queryKey: ["search-products", q, catId, visibility],
    queryFn: async () => {
      const term = q.trim();
      // Full-text search via RPC when there's a query; category filter uses column query.
      if (term && !catId) {
        const { data } = await supabase.rpc("search_products", { _q: term });
        const visibleRows = filterVisible((data as any[]) ?? [], visibility);
        const ids = visibleRows.map((p: any) => p.id);
        if (!ids.length) return [];
        const { data: prices } = await supabase.from("product_prices").select("product_id,price").in("product_id", ids);
        return visibleRows.map((p: any) => ({ ...p, product_prices: (prices ?? []).filter((x: any) => x.product_id === p.id) }));
      }
      let query = supabase.from("products")
        .select("id,name,image_url,stock,unit,is_featured,category_id,barcode,sku,is_customer_visible,product_prices(price)")
        .eq("is_active", true)
        .is("deleted_at", null);
      if (catId) {
        const { data: subs } = await supabase.from("categories").select("id").eq("parent_id", catId);
        const ids = [catId, ...((subs ?? []).map((s: any) => s.id))];
        query = query.in("category_id", ids);
      }
      if (term) query = query.or(`name.ilike.%${term}%,barcode.eq.${term},sku.eq.${term}`);
      const { data } = await query.order("sku", { ascending: true, nullsFirst: false }).limit(400);
      return filterVisible(data ?? [], visibility).slice(0, 200);
    },
  });

  return (
    <div className="space-y-4">
      <div className="relative">
        <SearchIcon className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
        <input
          value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="ابحث عن منتج..."
          className="w-full h-12 pr-10 pl-4 rounded-xl border bg-card focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>
      <ProductGrid items={(products as any) ?? []} />
    </div>
  );
}
