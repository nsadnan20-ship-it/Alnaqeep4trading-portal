import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ArrowRight, Tag, ChevronDown, Search as SearchIcon, Loader2 } from "lucide-react";
import { useMemo, useState } from "react";
import { ProductGrid } from "./_shop.shop.index";
import { useVisibility, filterVisible } from "@/lib/visibility";

export const Route = createFileRoute("/_shop/shop/category/$id")({
  component: CategoryPage,
});

function CategoryPage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const [openId, setOpenId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const visibility = useVisibility();

  const { data: category } = useQuery({
    queryKey: ["category", id],
    queryFn: async () => (await supabase.from("categories").select("*").eq("id", id).maybeSingle()).data,
  });

  const { data: subs } = useQuery({
    queryKey: ["subcategories", id],
    queryFn: async () => (await supabase.from("categories").select("*").eq("parent_id", id).order("sort_order")).data ?? [],
  });

  const hasSubs = (subs?.length ?? 0) > 0;

  const { data: products } = useQuery({
    queryKey: ["cat-products", id, hasSubs, visibility],
    enabled: !hasSubs,
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("id,name,sku,barcode,image_url,stock,unit,is_featured,category_id,is_customer_visible,product_prices(price)")
        .eq("is_active", true)
        .is("deleted_at", null)
        .eq("category_id", id)
        .order("sku", { ascending: true, nullsFirst: false })
        .limit(500);
      return filterVisible(data ?? [], visibility);
    },
  });

  return (
    <div className="space-y-4 animate-float-up">
      <div className="flex items-center justify-between gap-2">
        <button onClick={() => nav({ to: "/shop" })} className="text-sm text-primary flex items-center gap-1 hover:underline">
          <ArrowRight className="w-4 h-4" /> رجوع
        </button>
        <h2 className="text-lg font-extrabold truncate">{category?.name || "التصنيف"}</h2>
      </div>

      {hasSubs ? (
        <section className="space-y-2">
          <p className="text-xs text-muted-foreground">اختر تصنيفاً فرعياً لعرض أصنافه</p>
          <div className="space-y-2">
            {(subs ?? []).map((s: any) => (
              <SubcategoryAccordion
                key={s.id}
                sub={s}
                isOpen={openId === s.id}
                onToggle={() => setOpenId((cur) => (cur === s.id ? null : s.id))}
                search={q}
                setSearch={setQ}
              />
            ))}
          </div>
        </section>
      ) : (
        <ProductGrid items={(products as any) ?? []} />
      )}
    </div>
  );
}

function SubcategoryAccordion({
  sub, isOpen, onToggle, search, setSearch,
}: {
  sub: any; isOpen: boolean; onToggle: () => void; search: string; setSearch: (v: string) => void;
}) {
  const visibility = useVisibility();
  const { data: products, isLoading } = useQuery({
    queryKey: ["sub-products", sub.id, visibility],
    enabled: isOpen,
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("id,name,sku,barcode,image_url,stock,unit,is_featured,category_id,is_customer_visible,product_prices(price)")
        .eq("is_active", true)
        .is("deleted_at", null)
        .eq("category_id", sub.id)
        .order("sku", { ascending: true, nullsFirst: false })
        .limit(500);
      return filterVisible(data ?? [], visibility);
    },
  });

  const filtered = useMemo(() => {
    const list = products ?? [];
    const term = search.trim().toLowerCase();
    if (!term) return list;
    return list.filter((p: any) =>
      (p.name || "").toLowerCase().includes(term) ||
      (p.sku || "").toLowerCase().includes(term) ||
      (p.barcode || "").toLowerCase().includes(term)
    );
  }, [products, search]);

  return (
    <div className="border rounded-2xl bg-card overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center gap-3 p-3 hover:bg-muted/40 transition"
        aria-expanded={isOpen}
      >
        <div className="w-11 h-11 rounded-xl bg-emerald-50 ring-1 ring-emerald-200 flex items-center justify-center overflow-hidden shrink-0">
          {sub.image_url ? (
            <img src={sub.image_url} alt={sub.name} loading="lazy" className="w-full h-full object-cover" />
          ) : (
            <Tag className="w-5 h-5 text-emerald-700" />
          )}
        </div>
        <div className="flex-1 min-w-0 text-right">
          <div className="font-bold text-sm leading-tight line-clamp-1">{sub.name}</div>
        </div>
        <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {isOpen && (
        <div className="border-t p-3 space-y-3 bg-background/40">
          <div className="flex items-center gap-2 bg-background rounded-xl border px-3">
            <SearchIcon className="w-4 h-4 text-muted-foreground shrink-0" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث داخل الأصناف…"
              className="flex-1 h-9 min-w-0 bg-transparent text-sm focus:outline-none"
            />
          </div>
          {isLoading ? (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
          ) : (
            <ProductGrid items={filtered as any} />
          )}
        </div>
      )}
    </div>
  );
}
