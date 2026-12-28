import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/hooks/use-cart";
import {
  Package, Search as SearchIcon,
  ChevronLeft, Tag, Flame,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useVisibility, filterVisible } from "@/lib/visibility";
import { useLowStockSettings, getStockStatus } from "@/lib/stock-status";
import { useCategoryStrip } from "@/lib/ux/category-strip";
import { readPending, writePending, flushPending, PENDING_QTY_MESSAGE } from "@/lib/ux/pending-qty";


export const Route = createFileRoute("/_shop/shop/")({
  component: ShopHome,
});

export interface ProductRow {
  id: string; name: string; sku?: string | null; barcode?: string | null; image_url: string | null; stock: number; unit: string | null;
  is_featured: boolean; category_id: string | null; is_customer_visible?: boolean | null;
  product_prices: { price: number }[];
}


function ShopHome() {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const { add } = useCart();
  const visibility = useVisibility();

  // Main categories only — subcategories stay internal (admin ordering) and are never shown.
  const { data: cats } = useQuery({
    queryKey: ["main-categories"],
    staleTime: 5 * 60_000,
    queryFn: async () =>
      (await supabase.from("categories").select("id,name,sort_order").is("parent_id", null).order("sort_order")).data ?? [],
  });

  // Map of every category -> its main parent + internal sort weight, used to order products
  // by subcategory priority without ever exposing subcategory names to the customer.
  const { data: catIndex } = useQuery({
    queryKey: ["category-index"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("categories").select("id,parent_id,sort_order");
      const rows = data ?? [];
      const order = new Map<string, number>();
      for (const c of rows as any[]) if (!c.parent_id) order.set(c.id, c.sort_order ?? 0);
      const map = new Map<string, { root: string; rootOrder: number; weight: number }>();
      for (const c of rows as any[]) {
        const root = c.parent_id ?? c.id;
        map.set(c.id, {
          root,
          rootOrder: order.get(root) ?? 999,
          weight: c.parent_id ? (c.sort_order ?? 0) + 1 : 0,
        });
      }
      return map;
    },
  });

  // شريط المجموعات: الافتراضي من إعداد النظام + استعادة آخر اختيار (المرحلة السابعة).
  const { activeCat, setActiveCat, stripRef, rtl } = useCategoryStrip(cats as any);

  const catIds = useMemo(() => {
    if (!activeCat || !catIndex) return null;
    return [...catIndex.entries()].filter(([, v]) => v.root === activeCat).map(([id]) => id);
  }, [activeCat, catIndex]);

  const { data: products, isFetching } = useQuery({
    queryKey: ["shop-products", activeCat, visibility, catIds?.length],
    enabled: !!catIndex,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      let query = supabase
        .from("products")
        .select("id,name,sku,barcode,image_url,stock,unit,is_featured,category_id,is_customer_visible,product_prices(price)")
        .eq("is_active", true)
        .is("deleted_at", null);
      if (catIds) query = query.in("category_id", catIds.length ? catIds : ["00000000-0000-0000-0000-000000000000"]);
      const { data } = await query.order("sku", { ascending: true, nullsFirst: false }).limit(600);
      const rows = filterVisible((data as ProductRow[]) ?? [], visibility);
      // شبكة موحّدة: ترتيب حسب المجموعة الرئيسية ثم المجموعة الفرعية ثم رقم الصنف
      // (بدون أي أيقونات أو عناوين مجموعات داخل الشبكة).
      return rows.sort((a, b) => {
        const ia = catIndex?.get(a.category_id ?? "");
        const ib = catIndex?.get(b.category_id ?? "");
        const ra = ia?.rootOrder ?? 999, rb = ib?.rootOrder ?? 999;
        if (ra !== rb) return ra - rb;
        const wa = ia?.weight ?? 999, wb = ib?.weight ?? 999;
        if (wa !== wb) return wa - wb;
        return (a.sku ?? "").localeCompare(b.sku ?? "");
      });
    },
  });

  /**
   * اعتماد تلقائي عند مغادرة القسم: أي كمية > 0 تُضاف للطلب مع إشعار بسيط.
   * الحقل الفارغ أو 0 لا يمنع التنقل ولا يُعتبر خطأ.
   */
  const commitPending = () => {
    const n = flushPending((item, qty) => add(item, qty));
    if (n > 0) toast.success(n === 1 ? PENDING_QTY_MESSAGE : `${PENDING_QTY_MESSAGE} (${n} أصناف)`);
  };

  // اعتماد تلقائي أيضًا عند مغادرة الشاشة كليًا (منتج آخر، سلة، أي مسار).
  const commitRef = useRef(commitPending);
  commitRef.current = commitPending;
  useEffect(() => () => { commitRef.current(); }, []);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    commitPending();
    nav({ to: "/shop/search", search: { q } as any });
  };


  const activeName = activeCat ? (cats ?? []).find((c: any) => c.id === activeCat)?.name : "كل الأصناف";

  return (
    <div className="space-y-5 animate-float-up">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-hero-gradient text-primary-foreground shadow-soft">
        <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_15%_20%,white,transparent_40%),radial-gradient(circle_at_85%_80%,white,transparent_45%)]" />
        <div className="absolute -top-6 -left-6 w-32 h-32 rounded-full bg-gold/30 blur-2xl" />
        <div className="relative p-5 sm:p-6">
          <div className="flex items-center gap-2 text-[11px] font-bold tracking-wide">
            <span className="bg-gold text-primary px-2 py-0.5 rounded-full shadow-gold">تجارة الجملة</span>
            <span className="opacity-80">أسعار خاصة للتجار</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold mt-3 leading-tight">أهلاً بك في بوابة العامري</h2>
          <p className="text-sm opacity-90 mt-1">تصفّح، أضف للطلب، وأرسل طلبك بضغطة واحدة.</p>

          <form onSubmit={submitSearch} className="mt-4 flex items-center gap-2 bg-white/95 text-foreground rounded-2xl p-1.5 pr-4 shadow-card">
            <SearchIcon className="w-4 h-4 text-primary shrink-0" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ابحث عن صنف، رقم صنف، أو باركود…"
              className="flex-1 min-w-0 h-9 bg-transparent text-sm focus:outline-none placeholder:text-muted-foreground"
            />
            <button type="submit" className="h-9 px-3 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition">
              بحث
            </button>
          </form>
        </div>
      </section>

      {/* Single source of truth for categories: main groups only */}
      <section className="sticky top-0 z-20 -mx-4 px-4 py-2 bg-background/90 backdrop-blur border-b">
        <div
          ref={stripRef}
          dir={rtl ? "rtl" : "ltr"}
          className="overflow-x-auto scrollbar-none -mx-1 px-1 snap-x snap-mandatory"
          style={{ WebkitOverflowScrolling: "touch", scrollBehavior: "smooth", overscrollBehaviorX: "contain" }}
        >
          <div className="flex gap-2 min-w-min">
            {(cats ?? []).map((c: any) => (
              <CatChip key={c.id} label={c.name} active={activeCat === c.id} onClick={() => { commitPending(); setActiveCat(c.id); }} />
            ))}
            <CatChip label="الكل" active={!activeCat} onClick={() => { commitPending(); setActiveCat(null); }} />
          </div>

        </div>
      </section>

      {/* Products */}
      <section>
        <SectionHeader
          icon={<Tag className="w-4 h-4" />}
          title={activeName || "الأصناف"}
        />
        <div className={`transition-opacity ${isFetching ? "opacity-60" : "opacity-100"}`}>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 mt-3">
            {(products ?? []).map((p) => <ProductCard key={p.id} p={p} />)}
          </div>
          {products && products.length === 0 && (
            <p className="text-center text-muted-foreground py-8 text-sm">لا توجد أصناف في هذه المجموعة</p>
          )}
        </div>
      </section>
    </div>
  );
}

function CatChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      data-active={active}
      onClick={onClick}
      className={`shrink-0 snap-start px-4 h-9 rounded-full text-[13px] font-bold border transition whitespace-nowrap ${
        active
          ? "bg-primary text-primary-foreground border-primary shadow-soft"
          : "bg-card hover:bg-muted border-border"
      }`}
    >
      {label}
    </button>
  );
}

function SectionHeader({
  icon, title, subtitle, actionTo, actionLabel, highlight,
}: {
  icon: React.ReactNode; title: string; subtitle?: string;
  actionTo?: string; actionLabel?: string; highlight?: boolean;
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${highlight ? "bg-gold-gradient text-primary shadow-gold" : "bg-primary/10 text-primary"}`}>
          {icon}
        </div>
        <div className="min-w-0">
          <h3 className="font-extrabold text-base leading-tight truncate">{title}</h3>
          {subtitle && <p className="text-[11px] text-muted-foreground truncate">{subtitle}</p>}
        </div>
      </div>
      {actionTo && actionLabel && (
        <Link to={actionTo as any} className="text-xs font-bold text-primary hover:underline flex items-center gap-0.5 shrink-0">
          {actionLabel} <ChevronLeft className="w-3.5 h-3.5" />
        </Link>
      )}
    </div>
  );
}

export function ProductGrid({ items }: { items: ProductRow[] }) {
  if (!items.length) return <p className="text-center text-muted-foreground py-6 text-sm">لا توجد منتجات</p>;
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-3">
      {items.map((p) => <ProductCard key={p.id} p={p} />)}
    </div>
  );
}

export function ProductCard({ p, compact }: { p: ProductRow; compact?: boolean }) {
  const { add } = useCart();
  const [qty, setQty] = useState<string>("");

  // تنظيف الحالة عند تبدّل الصنف: لا تبقى قيمة قديمة أو مخفية في الحقل.
  useEffect(() => {
    const v = readPending()[p.id] ?? "";
    setQty(Number(v) > 0 ? v : "");
  }, [p.id]);

  const lowStock = useLowStockSettings();
  // Pricing is computed internally only — never rendered on customer screens.
  const price = p.product_prices[0]?.price ?? 0;

  const snapshot = () => ({
    productId: p.id, sku: p.sku, barcode: p.barcode, name: p.name,
    price, image: p.image_url, unit: p.unit || "قطعة",
  });

  const changeQty = (value: string) => {
    const v = value.replace(/\D/g, "");
    setQty(v);
    // القيمة الفارغة أو 0 تُمسح من المخزن ولا تُعتبر خطأ.
    writePending(p.id, v, snapshot());
  };

  const addProduct = () => {
    const n = Number(qty || 0);
    if (p.stock <= 0) return toast.error("المنتج غير متوفر");
    if (!n) return toast.error("حدّد الكمية أولاً");
    add(snapshot(), n);
    setQty("");
    writePending(p.id, "");
    toast.success("تمت الإضافة للطلب");
  };

  const status = getStockStatus(p as any, lowStock);

  return (
    <div className="group relative bg-card border rounded-2xl overflow-hidden hover:shadow-soft hover:-translate-y-0.5 transition-all duration-200">
      {p.is_featured && (
        <div className="absolute top-2 right-2 z-10 flex items-center gap-1 bg-gold-gradient text-primary text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-gold">
          <Flame className="w-3 h-3" /> مميز
        </div>
      )}
      <span className={`absolute top-2 left-2 z-10 text-[10px] font-bold px-2 py-0.5 rounded-full ring-1 ${status.cls}`}>
        {status.label}
      </span>

      <div className="block aspect-square bg-muted overflow-hidden">
        {p.image_url ? (
          <img
            src={p.image_url}
            alt={p.name}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-ivory-gradient">
            <Package className="w-10 h-10 text-muted-foreground" />
          </div>
        )}
      </div>

      <div className={`p-2.5 ${compact ? "space-y-2" : "space-y-2.5"}`}>
        {/* اسم الصنف أسفل الصورة — واضح وبسطرين كحد أقصى دون اقتطاع الكلمات */}
        <div
          title={p.name}
          className="block font-bold text-[14px] leading-6 line-clamp-2 min-h-[3rem] break-words text-center"
        >
          {p.name}
        </div>

        <div className="flex items-stretch gap-1.5">
          <input
            value={qty}
            onChange={(e) => changeQty(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onKeyDown={(e) => { if (e.key === "Enter") addProduct(); }}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            name={`qty-${p.id}`}
            data-form-type="other"
            data-lpignore="true"
            data-1p-ignore="true"
            placeholder="الكمية"
            aria-label="الكمية"
            className={`w-16 shrink-0 h-10 rounded-md border text-center text-sm font-bold focus:outline-none focus:ring-2 transition ${
              Number(qty) > 0 && p.stock > 0
                ? "border-teal-400 bg-teal-50 text-teal-900 ring-2 ring-teal-300/50 focus:ring-teal-400"
                : "bg-background focus:ring-primary/40"
            }`}
          />
          <button
            type="button"
            onClick={addProduct}
            disabled={p.stock <= 0}
            className={`flex-1 min-w-0 h-10 rounded-md text-[12px] font-extrabold flex items-center justify-center disabled:opacity-50 hover:opacity-90 active:scale-[0.98] transition ${
              Number(qty) > 0 && p.stock > 0
                ? "animate-add-glow bg-teal-600 text-white ring-2 ring-teal-300 shadow-md"
                : "bg-primary text-primary-foreground"
            }`}

          >
            {Number(qty) > 0 && p.stock > 0 ? `اعتماد الكمية (${Number(qty)})` : "إضافة للطلبية"}
          </button>
        </div>

      </div>


    </div>
  );
}
