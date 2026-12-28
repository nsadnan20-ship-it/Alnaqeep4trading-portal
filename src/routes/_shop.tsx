import { createFileRoute, Outlet, Link, useNavigate, useLocation } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useCart } from "@/hooks/use-cart";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRealtime } from "@/lib/realtime/channel";
import { Home, Search, ClipboardList, User, Shield, Bell, Megaphone, RefreshCw, Tag } from "lucide-react";
import InstallPrompt from "@/components/InstallPrompt";
import Countdown from "@/components/Countdown";
import { installOutboxListeners } from "@/lib/order-outbox";
import { useSystemConfig } from "@/lib/config/system-config";
import { toast } from "sonner";

export const Route = createFileRoute("/_shop")({
  component: ShopLayout,
});

function ShopLayout() {
  const { user, profile, loading, isAdmin } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const { count } = useCart();
  const qc = useQueryClient();
  const { config: sysConfig } = useSystemConfig();

  const handleRefresh = async () => {
    await qc.invalidateQueries();
    try {
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update()));
      }
    } catch {}
    toast.success("تم التحديث");
  };

  // إشعارات عامة فقط (بدون تحديثات حالة الطلبات) — هذه تظهر في جرس الإشعارات.
  const { data: unreadCount } = useQuery({
    queryKey: ["notif-count"],
    enabled: !!user,
    refetchInterval: 60000,
    queryFn: async () => {
      if (!user) return 0;
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .is("read_at", null)
        .is("order_id", null)
        .or(`audience.neq.user,user_id.eq.${user.id}`);
      return count ?? 0;
    },
  });

  // تحديثات حالة الطلبات — تظهر كشارة على تبويب «طلباتي» فقط.
  const { data: orderUpdates } = useQuery({
    queryKey: ["order-updates-count"],
    enabled: !!user,
    refetchInterval: 60000,
    queryFn: async () => {
      if (!user) return 0;
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .is("read_at", null)
        .not("order_id", "is", null)
        .eq("user_id", user.id);
      return count ?? 0;
    },
  });


  // Realtime: refresh unread badge instantly on new notifications
  useRealtime(user ? `notif-badge-${user.id}` : null, [{ table: "notifications" }], () => {
    qc.invalidateQueries({ queryKey: ["notif-count"] });
    qc.invalidateQueries({ queryKey: ["order-updates-count"] });
  }, [user?.id, qc]);


  const { data: settings } = useQuery({
    queryKey: ["public-settings"],
    enabled: !!user,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 60000,
    queryFn: async () => {
      const [s, o] = await Promise.all([
        supabase.from("admin_settings").select("store_name,daily_offer").eq("id", 1).maybeSingle(),
        (supabase as any).from("offer_items").select("id,label,price,expires_at").or("expires_at.is.null,expires_at.gt." + new Date().toISOString()).order("sort_order", { ascending: true }).order("created_at", { ascending: false }),
      ]);
      return { ...(s.data ?? {}), offer_items: o.data ?? [] } as any;
    },
  });

  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth", replace: true });
  }, [user, loading, nav]);

  useEffect(() => { installOutboxListeners(); }, []);

  // One account = one device — re-verified on every shop session.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const { verifyDevice } = await import("@/lib/device-guard");
      const check = await verifyDevice();
      if (cancelled || check !== "blocked") return;
      await supabase.auth.signOut();
      toast.error("هذا الحساب مرتبط بجهاز آخر — تم إرسال طلب تغيير الجهاز للإدارة");
      nav({ to: "/auth", replace: true });
    })();
    return () => { cancelled = true; };
  }, [user, nav]);


  if (loading || !user) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">جارٍ التحميل...</div>;
  }
  if (profile && !profile.is_active) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" dir="rtl">
        <div className="max-w-sm text-center">
          <h1 className="text-xl font-bold">تم تعليق حسابك</h1>
          <p className="text-muted-foreground mt-2">يرجى التواصل مع إدارة المتجر.</p>
        </div>
      </div>
    );
  }
  if (profile && (profile as any).is_approved === false) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" dir="rtl">
        <div className="max-w-sm text-center">
          <h1 className="text-xl font-bold">حسابك قيد المراجعة</h1>
          <p className="text-muted-foreground mt-2">سيتم تفعيل حسابك بعد موافقة الإدارة.</p>
        </div>
      </div>
    );
  }

  const offersEnabled = sysConfig.ux.offersSectionEnabled;
  const tabs: { to: string; label: string; icon: typeof Home | null; badge?: number }[] = [
    { to: "/shop", label: "الرئيسية", icon: Home },
    offersEnabled
      ? { to: "/shop/offers", label: "العروض", icon: Tag }
      : { to: "/shop/search", label: "البحث", icon: Search },
    // تبويب الطلب بدون أيقونة سلة (بصريًا فقط) — الوظيفة كما هي.
    { to: "/shop/cart", label: "الطلب", icon: null, badge: count },
    { to: "/shop/orders", label: "طلباتي", icon: ClipboardList, badge: orderUpdates || undefined },
    { to: "/shop/profile", label: "حسابي", icon: User },
  ];

  return (
    <div className="min-h-screen bg-background pb-20" dir="rtl">
      <header className="bg-hero-gradient text-primary-foreground sticky top-0 z-30 shadow-soft">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/shop" className="font-extrabold text-lg">{(settings as any)?.store_name || "بوابة العامري لتجارة المواد الغذائية"}</Link>
          <div className="flex items-center gap-2">
            <button onClick={handleRefresh} className="p-2 rounded-full bg-white/15 hover:bg-white/25 transition" title="تحديث">
              <RefreshCw className="w-5 h-5" />
            </button>
            <Link to="/shop/notifications" className="relative p-2 rounded-full bg-white/15 hover:bg-white/25 transition" title="الإشعارات">
              <Bell className="w-5 h-5" />
              {(unreadCount ?? 0) > 0 && (
                <span className="absolute -top-1 -left-1 bg-destructive text-destructive-foreground rounded-full min-w-4 h-4 px-1 flex items-center justify-center text-[10px] font-bold">
                  {unreadCount}
                </span>
              )}
            </Link>
            {isAdmin && (
              <Link to="/admin" className="p-2 rounded-full bg-white/15 hover:bg-white/25 transition" title="الإدارة">
                <Shield className="w-5 h-5" />
              </Link>
            )}
          </div>
        </div>
        {(() => {
          const s: any = settings || {};
          const items: any[] = s.offer_items || [];
          const hasHeader = !!s.daily_offer;
          if (!hasHeader && items.length === 0) return null;
          const nodes: ReactNode[] = [];
          if (hasHeader) nodes.push(<span key="hdr">{s.daily_offer}</span>);
          items.forEach((it, idx) => {
            nodes.push(
              <span key={`i-${idx}`} className="inline-flex items-center gap-1.5">
                <span>{it.price != null ? `${it.label} — ${it.price} ريال` : it.label}</span>
                {it.expires_at && (
                  <span className="inline-flex items-center gap-1 bg-primary/15 text-primary rounded-full px-2 py-0.5 text-[11px] font-bold">
                    ينتهي خلال <Countdown to={it.expires_at} />
                  </span>
                )}
              </span>
            );
          });
          const separator = <span className="mx-3 text-primary/60">★</span>;
          const withSep = (arr: ReactNode[]) =>
            arr.flatMap((n, i) => (i === 0 ? [n] : [<span key={`sep-${i}`}>{separator}</span>, n]));
          return (
            <div className="relative overflow-hidden bg-gold-gradient text-primary border-y-2 border-gold/60 shadow-soft">
              <div className="absolute inset-0 pointer-events-none opacity-40 bg-[linear-gradient(90deg,transparent,white,transparent)] w-1/3 animate-shine" />
              <div className="relative max-w-4xl mx-auto flex items-center gap-2.5 py-2.5 px-4">
                <div className="flex items-center gap-1.5 shrink-0 bg-primary text-primary-foreground rounded-full px-3 py-1.5 shadow-soft ring-2 ring-gold/50">
                  <Megaphone className="w-4 h-4 animate-soft-pulse" />
                  <span className="text-xs font-extrabold tracking-wide">عرض اليوم</span>
                </div>
                <div className="flex-1 overflow-hidden">
                  <div className="whitespace-nowrap animate-marquee font-black text-base sm:text-lg tracking-wide inline-flex items-center [text-shadow:0_1px_0_rgba(255,255,255,0.6)]">
                    {withSep(nodes)}
                    <span className="mx-3 text-primary/60">★</span>
                    {withSep(nodes)}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </header>

      <main className="max-w-4xl mx-auto px-4 py-4">
        <Outlet />
      </main>


      <nav className="fixed bottom-0 inset-x-0 bg-card border-t z-30">
        <div className="max-w-4xl mx-auto grid grid-cols-5">
          {tabs.map(({ to, label, icon: Icon, badge }) => {
            const active = loc.pathname === to || (to !== "/shop" && loc.pathname.startsWith(to));
            return (
              <Link key={to} to={to as any} className={`flex flex-col items-center py-2 gap-1 text-xs relative transition ${active ? "text-primary" : "text-muted-foreground"}`}>
                <div className="relative">
                  {Icon ? <Icon className="w-5 h-5" /> : <span className="block w-5 h-5" />}
                  {badge ? (
                    <span className="absolute -top-2 -left-2 bg-destructive text-destructive-foreground rounded-full min-w-5 h-5 px-1 flex items-center justify-center text-[10px] font-bold">
                      {badge}
                    </span>
                  ) : null}
                </div>
                <span className="font-medium">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
      <InstallPrompt />
    </div>
  );
}
