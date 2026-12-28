import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Home, Search, ShoppingCart, ClipboardList, User, Megaphone,
  Plus, Minus, Trash2, ArrowRight, ShieldCheck, Copy, Check,
} from "lucide-react";
import { toast, Toaster } from "sonner";

export const Route = createFileRoute("/demo")({
  head: () => ({
    meta: [
      { title: "عرض تجريبي — بوابة العامري" },
      { name: "description", content: "وضع تجريبي آمن ومعزول لاستعراض تجربة المتجر دون بيانات حقيقية." },
      { name: "robots", content: "noindex,nofollow" },
      { property: "og:title", content: "عرض تجريبي — بوابة العامري" },
      { property: "og:description", content: "بيئة معزولة لتقييم واجهات التطبيق فقط." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DemoApp,
});

// ---- Mock (anonymized) data — no DB, no secrets ----
type DemoProduct = { id: string; name: string; sku: string; unit: string; price: number; stock: number; category: string; image: string };
const CATS = [
  { id: "grains", name: "حبوب وبقوليات" },
  { id: "oils", name: "زيوت وسمن" },
  { id: "dairy", name: "ألبان وأجبان" },
  { id: "canned", name: "معلبات" },
  { id: "spices", name: "بهارات وتوابل" },
  { id: "drinks", name: "مشروبات" },
];
const P = (i: number, name: string, cat: string, price: number, unit = "كرتون"): DemoProduct => ({
  id: `demo-${i}`, name, sku: `SKU-${1000 + i}`, unit, price, stock: 20 + (i * 7) % 80, category: cat,
  image: `https://images.unsplash.com/photo-15${(10000000 + i * 137) % 90000000}?w=400&q=60&auto=format`,
});
const PRODUCTS: DemoProduct[] = [
  P(1, "أرز بسمتي فاخر 5كجم", "grains", 12500),
  P(2, "أرز مصري 5كجم", "grains", 8900),
  P(3, "عدس أحمر 1كجم", "grains", 1450, "كيس"),
  P(4, "فاصولياء بيضاء 1كجم", "grains", 1200, "كيس"),
  P(5, "زيت دوار الشمس 1.5لتر", "oils", 3200),
  P(6, "زيت زيتون بكر 1لتر", "oils", 6800),
  P(7, "سمن نباتي 1كجم", "oils", 2900),
  P(8, "حليب مبخر 170جم", "dairy", 350, "علبة"),
  P(9, "جبن مثلثات 120جم", "dairy", 850, "علبة"),
  P(10, "لبنة كاملة الدسم 500جم", "dairy", 1650),
  P(11, "تونة بزيت الزيتون 160جم", "canned", 950, "علبة"),
  P(12, "فول مدمس 400جم", "canned", 420, "علبة"),
  P(13, "طماطم مقشرة 400جم", "canned", 480, "علبة"),
  P(14, "كمون مطحون 100جم", "spices", 380, "كيس"),
  P(15, "كركم مطحون 100جم", "spices", 340, "كيس"),
  P(16, "بهارات مشكلة 200جم", "spices", 620, "علبة"),
  P(17, "ماء معدني 1.5لتر × 6", "drinks", 780, "كرتون"),
  P(18, "عصير برتقال 1لتر", "drinks", 620, "علبة"),
];
const OFFERS = [
  { label: "أرز بسمتي فاخر", price: 11900 },
  { label: "زيت زيتون بكر", price: 6500 },
  { label: "جبن مثلثات", price: 790 },
];
const DEMO_ORDERS = [
  { id: "DEMO-0001", date: "2026-07-20", total: 45600, status: "تم التسليم", items: 6 },
  { id: "DEMO-0002", date: "2026-07-23", total: 18900, status: "قيد التجهيز", items: 3 },
  { id: "DEMO-0003", date: "2026-07-25", total: 32400, status: "قيد التوصيل", items: 4 },
];

type Tab = "home" | "search" | "cart" | "orders" | "profile";
type CartItem = { id: string; name: string; unit: string; price: number; qty: number; image: string };
const fmt = (n: number) => new Intl.NumberFormat("ar-YE").format(n) + " ريال";

function DemoApp() {
  const [tab, setTab] = useState<Tab>("home");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [copied, setCopied] = useState(false);

  // sessionStorage only — wiped on tab close
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("demo_cart");
      if (raw) setCart(JSON.parse(raw));
    } catch {}
  }, []);
  useEffect(() => {
    try { sessionStorage.setItem("demo_cart", JSON.stringify(cart)); } catch {}
  }, [cart]);

  const addToCart = (p: DemoProduct, qty = 1) => {
    setCart((prev) => {
      const ex = prev.find((x) => x.id === p.id);
      if (ex) return prev.map((x) => x.id === p.id ? { ...x, qty: x.qty + qty } : x);
      return [...prev, { id: p.id, name: p.name, unit: p.unit, price: p.price, qty, image: p.image }];
    });
    toast.success("أُضيف إلى الطلب (تجريبي)");
  };
  const setQty = (id: string, qty: number) => {
    if (qty <= 0) return setCart((p) => p.filter((x) => x.id !== id));
    setCart((p) => p.map((x) => x.id === id ? { ...x, qty } : x));
  };
  const clearSession = () => {
    sessionStorage.removeItem("demo_cart");
    setCart([]);
    toast.success("تم مسح جلسة العرض التجريبي");
  };
  const shareLink = async () => {
    const url = typeof window !== "undefined" ? `${window.location.origin}/demo` : "/demo";
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
      toast.success("تم نسخ رابط العرض التجريبي");
    } catch {
      toast.error("تعذّر النسخ");
    }
  };

  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const count = cart.reduce((s, i) => s + i.qty, 0);

  return (
    <div className="min-h-screen bg-background pb-24" dir="rtl">
      <Toaster position="top-center" richColors />

      {/* Demo banner */}
      <div className="bg-amber-500/95 text-amber-950 text-xs font-bold">
        <div className="max-w-4xl mx-auto px-4 py-2 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" />
            <span>وضع العرض التجريبي — بيانات وهمية معزولة، لا تتصل بقاعدة البيانات ولا تُنفَّذ طلبات حقيقية.</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={shareLink} className="inline-flex items-center gap-1 bg-amber-950 text-amber-50 rounded-full px-3 py-1 hover:opacity-90">
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} مشاركة الرابط
            </button>
            <button onClick={clearSession} className="inline-flex items-center gap-1 bg-white/60 rounded-full px-3 py-1 hover:bg-white/80">
              <Trash2 className="w-3.5 h-3.5" /> مسح الجلسة
            </button>
          </div>
        </div>
      </div>

      {/* Header */}
      <header className="bg-hero-gradient text-primary-foreground sticky top-0 z-30 shadow-soft">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <button onClick={() => setTab("home")} className="font-extrabold text-lg">
            بوابة العامري <span className="opacity-80 text-sm">— عرض تجريبي</span>
          </button>
          <Link to="/" className="text-xs bg-white/15 hover:bg-white/25 rounded-full px-3 py-1 inline-flex items-center gap-1">
            الخروج <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        <div className="relative overflow-hidden bg-gold-gradient text-primary border-y border-gold/40">
          <div className="max-w-4xl mx-auto flex items-center gap-2 py-2 px-4">
            <div className="flex items-center gap-1.5 shrink-0 bg-primary text-primary-foreground rounded-full px-2.5 py-1">
              <Megaphone className="w-3.5 h-3.5" />
              <span className="text-[10px] font-extrabold">عرض اليوم (تجريبي)</span>
            </div>
            <div className="flex-1 overflow-hidden">
              <div className="whitespace-nowrap animate-marquee font-extrabold text-sm inline-flex items-center gap-6">
                {OFFERS.concat(OFFERS).map((o, i) => (
                  <span key={i}>{o.label} — {fmt(o.price)}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-4">
        {tab === "home" && <HomeView onOpenCat={() => setTab("search")} onAdd={addToCart} />}
        {tab === "search" && <SearchView onAdd={addToCart} />}
        {tab === "cart" && <CartView cart={cart} setQty={setQty} total={total} onCheckout={() => {
          toast.info("هذا وضع تجريبي — لا تُنفَّذ طلبات حقيقية");
        }} />}
        {tab === "orders" && <OrdersView />}
        {tab === "profile" && <ProfileView onClear={clearSession} />}
      </main>

      <nav className="fixed bottom-0 inset-x-0 bg-card border-t z-30">
        <div className="max-w-4xl mx-auto grid grid-cols-5">
          {([
            { k: "home", label: "الرئيسية", Icon: Home },
            { k: "search", label: "البحث", Icon: Search },
            { k: "cart", label: "الطلب", Icon: ShoppingCart, badge: count },
            { k: "orders", label: "طلباتي", Icon: ClipboardList },
            { k: "profile", label: "حسابي", Icon: User },
          ] as { k: Tab; label: string; Icon: typeof Home; badge?: number }[]).map(({ k, label, Icon, badge }) => {
            const active = tab === k;
            return (
              <button key={k} onClick={() => setTab(k)} className={`flex flex-col items-center py-2 gap-1 text-xs relative transition ${active ? "text-primary" : "text-muted-foreground"}`}>
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {badge ? (
                    <span className="absolute -top-2 -left-2 bg-destructive text-destructive-foreground rounded-full min-w-5 h-5 px-1 flex items-center justify-center text-[10px] font-bold">
                      {badge}
                    </span>
                  ) : null}
                </div>
                <span className="font-medium">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function HomeView({ onOpenCat, onAdd }: { onOpenCat: () => void; onAdd: (p: DemoProduct) => void }) {
  const featured = PRODUCTS.slice(0, 6);
  return (
    <div className="space-y-6">
      <section>
        <h2 className="font-bold mb-2">التصنيفات</h2>
        <div className="grid grid-cols-3 gap-2">
          {CATS.map((c) => (
            <button key={c.id} onClick={onOpenCat} className="rounded-xl bg-card border p-3 text-sm font-semibold hover:border-primary transition">
              {c.name}
            </button>
          ))}
        </div>
      </section>
      <section>
        <h2 className="font-bold mb-2">مميزة اليوم</h2>
        <div className="grid grid-cols-2 gap-3">
          {featured.map((p) => <ProductCard key={p.id} p={p} onAdd={onAdd} />)}
        </div>
      </section>
    </div>
  );
}

function SearchView({ onAdd }: { onAdd: (p: DemoProduct) => void }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const list = useMemo(() => PRODUCTS.filter((p) =>
    (!cat || p.category === cat) &&
    (!q || p.name.includes(q) || p.sku.includes(q))
  ), [q, cat]);
  return (
    <div className="space-y-3">
      <input
        value={q} onChange={(e) => setQ(e.target.value)}
        placeholder="ابحث عن صنف أو SKU..."
        className="w-full rounded-xl border bg-card px-4 py-3 outline-none focus:border-primary"
      />
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button onClick={() => setCat(null)} className={`shrink-0 rounded-full px-3 py-1 text-xs border ${!cat ? "bg-primary text-primary-foreground" : "bg-card"}`}>الكل</button>
        {CATS.map((c) => (
          <button key={c.id} onClick={() => setCat(c.id)} className={`shrink-0 rounded-full px-3 py-1 text-xs border ${cat === c.id ? "bg-primary text-primary-foreground" : "bg-card"}`}>
            {c.name}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {list.map((p) => <ProductCard key={p.id} p={p} onAdd={onAdd} />)}
        {list.length === 0 && <div className="col-span-2 text-center text-sm text-muted-foreground py-8">لا نتائج</div>}
      </div>
    </div>
  );
}

function ProductCard({ p, onAdd }: { p: DemoProduct; onAdd: (p: DemoProduct) => void }) {
  return (
    <div className="rounded-xl border bg-card p-3 flex flex-col">
      <div className="aspect-square rounded-lg bg-muted mb-2 flex items-center justify-center text-3xl">🛒</div>
      <div className="font-bold text-sm line-clamp-2 min-h-[2.5rem]">{p.name}</div>
      <div className="text-xs text-muted-foreground mt-1">{p.unit} · {p.sku}</div>
      <div className="mt-1 font-extrabold text-primary">{fmt(p.price)}</div>
      <button onClick={() => onAdd(p)} className="mt-2 inline-flex items-center justify-center gap-1 bg-primary text-primary-foreground rounded-lg py-2 text-sm font-bold hover:opacity-90">
        <Plus className="w-4 h-4" /> إضافة
      </button>
    </div>
  );
}

function CartView({ cart, setQty, total, onCheckout }: { cart: CartItem[]; setQty: (id: string, q: number) => void; total: number; onCheckout: () => void }) {
  if (cart.length === 0) return <div className="text-center text-muted-foreground py-16">الطلب فارغ</div>;
  return (
    <div className="space-y-3">
      {cart.map((i) => (
        <div key={i.id} className="rounded-xl border bg-card p-3 flex items-center gap-3">
          <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center">🛒</div>
          <div className="flex-1">
            <div className="font-bold text-sm">{i.name}</div>
            <div className="text-xs text-muted-foreground">{fmt(i.price)} / {i.unit}</div>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => setQty(i.id, i.qty - 1)} className="w-8 h-8 rounded-full border flex items-center justify-center"><Minus className="w-3 h-3" /></button>
            <span className="w-8 text-center font-bold">{i.qty}</span>
            <button onClick={() => setQty(i.id, i.qty + 1)} className="w-8 h-8 rounded-full border flex items-center justify-center"><Plus className="w-3 h-3" /></button>
          </div>
        </div>
      ))}
      <div className="rounded-xl bg-card border p-4 flex items-center justify-between">
        <span className="font-bold">الإجمالي</span>
        <span className="font-extrabold text-primary text-lg">{fmt(total)}</span>
      </div>
      <button onClick={onCheckout} className="w-full bg-primary text-primary-foreground rounded-xl py-3 font-bold">
        إرسال الطلب (تجريبي — غير فعّال)
      </button>
      <p className="text-xs text-center text-muted-foreground">لن يتم حفظ أو إرسال أي بيانات — هذا وضع عرض فقط.</p>
    </div>
  );
}

function OrdersView() {
  return (
    <div className="space-y-3">
      {DEMO_ORDERS.map((o) => (
        <div key={o.id} className="rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between">
            <span className="font-extrabold">{o.id}</span>
            <span className="text-xs bg-primary/10 text-primary rounded-full px-2 py-0.5 font-bold">{o.status}</span>
          </div>
          <div className="text-xs text-muted-foreground mt-1">{o.date} · {o.items} أصناف</div>
          <div className="mt-2 font-bold text-primary">{fmt(o.total)}</div>
        </div>
      ))}
    </div>
  );
}

function ProfileView({ onClear }: { onClear: () => void }) {
  return (
    <div className="space-y-3">
      <div className="rounded-xl border bg-card p-4">
        <div className="font-extrabold">زائر تجريبي</div>
        <div className="text-xs text-muted-foreground">هوية مجهولة — لا حساب ولا بيانات محفوظة</div>
      </div>
      <div className="rounded-xl border bg-card p-4 text-sm space-y-2">
        <div className="font-bold">ملاحظات الأمان</div>
        <ul className="list-disc pr-4 text-muted-foreground space-y-1">
          <li>لا يوجد اتصال بقاعدة البيانات الحقيقية.</li>
          <li>لا يمكن الوصول للوحة الإدارة أو أي بيانات حساسة.</li>
          <li>البيانات المعروضة وهمية 100%.</li>
          <li>الجلسة تُحذف تلقائيًا عند إغلاق التبويب.</li>
        </ul>
      </div>
      <button onClick={onClear} className="w-full rounded-xl border bg-card py-3 font-bold inline-flex items-center justify-center gap-2">
        <Trash2 className="w-4 h-4" /> مسح جلسة العرض الآن
      </button>
    </div>
  );
}
