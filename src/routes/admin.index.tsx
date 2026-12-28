import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatMoney } from "@/lib/tiers";
import { usePermissions } from "@/hooks/use-permissions";
import { QuickEditPanel } from "@/components/admin/QuickEditPanel";
import { readUsage, sortByUsage, trackUsage, adaptiveOrderEnabled, setAdaptiveOrderEnabled } from "@/lib/ux/usage-stats";
import {
  Users, Package, ClipboardList, DollarSign, Boxes, Bell, Brain, ArrowLeft, BellRing,
} from "lucide-react";

export const Route = createFileRoute("/admin/")({
  component: AdminDash,
});


/**
 * Executive Dashboard — الصفحة الرئيسية للوحة التحكم.
 * تعرض: KPI · الطلبات · العملاء · المبيعات · المخزون · الذكاء الاصطناعي · التنبيهات · صحة النظام
 */
function AdminDash() {
  const { navGroups, can } = usePermissions();

  // Smart Adaptive Dashboard — إعادة ترتيب الوحدات والصفحات حسب الاستخدام الفعلي.
  const usage = useMemo(() => readUsage(), []);
  const [adaptive, setAdaptive] = useState(true);
  useEffect(() => { setAdaptive(adaptiveOrderEnabled()); }, []);
  const baseGroups = useMemo(() => navGroups.filter((g) => g.module.id !== "dashboard"), [navGroups]);
  const adaptiveGroups = useMemo(
    () => (adaptive ? sortByUsage(baseGroups, (g) => `module:${g.module.id}`, usage) : baseGroups),
    [baseGroups, usage, adaptive],
  );



  const { data: stats } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: async () => {
      const [{ count: customersCount }, { count: productsCount }, { count: ordersCount }, { data: revData }] = await Promise.all([
        supabase.from("profiles").select("*", { count: "exact", head: true }),
        supabase.from("products").select("*", { count: "exact", head: true }),
        supabase.from("orders").select("*", { count: "exact", head: true }),
        supabase.from("orders").select("total"),
      ]);
      const revenue = (revData ?? []).reduce((s: number, r: any) => s + Number(r.total), 0);
      return { customersCount: customersCount ?? 0, productsCount: productsCount ?? 0, ordersCount: ordersCount ?? 0, revenue };
    },
  });

  const { data: ops } = useQuery({
    queryKey: ["admin-exec-ops"],
    refetchInterval: 60000,
    queryFn: async () => {
      const [pending, lowStock, unread] = await Promise.all([
        supabase.from("orders").select("id", { count: "exact", head: true }).in("status", ["pending", "reviewing"]),
        supabase.from("products").select("id", { count: "exact", head: true }).lte("stock", 5),
        supabase.from("notifications").select("id", { count: "exact", head: true }).eq("audience", "admin").is("read_at", null),
      ]);
      return {
        pending: pending.count ?? 0,
        lowStock: lowStock.count ?? 0,
        unread: unread.count ?? 0,
      };
    },
  });

  // شريط التنبيهات العلوي — الطلبات غير المقروءة خلال آخر 24 ساعة فقط.
  // العدد يُخصم فورًا بمجرد فتح الطلب (admin_read_at) عبر Realtime/إعادة الجلب.
  const { data: newOrders } = useQuery({
    queryKey: ["admin-new-orders"],
    refetchInterval: 30000,
    queryFn: async () => {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const { count } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .is("admin_read_at", null)
        .gte("created_at", since);
      const { count: todayCount } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .gte("created_at", since);
      return { unread: count ?? 0, today: todayCount ?? 0 };
    },
  });


  const { data: aiAlerts } = useQuery({
    queryKey: ["admin-exec-ai-alerts"],
    enabled: can("ai.view"),
    queryFn: async () => {
      const { data } = await supabase
        .from("ai_alerts" as any)
        .select("id,title,severity,created_at")
        .order("created_at", { ascending: false })
        .limit(5);
      return (data as any[]) ?? [];
    },
  });

  const { data: recent } = useQuery({
    queryKey: ["recent-orders"],
    queryFn: async () => (await supabase
      .from("orders")
      .select("id,order_number,total,status,created_at,profiles!orders_user_id_profiles_fkey(full_name,shop_name)")
      .order("created_at", { ascending: false })
      .limit(10)).data ?? [],
  });

  return (
    <div className="space-y-4">
      {/* 1) شريط التنبيهات العلوي — طلبات آخر 24 ساعة غير المقروءة فقط */}
      {(newOrders?.unread ?? 0) > 0 && (
        <Link
          to="/admin/orders"
          hash="today-orders"
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-primary/50 bg-primary/10 p-4 hover:bg-primary/15 transition"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
              <BellRing className="w-4 h-4" />
              <span className="absolute -top-1 -left-1 h-3 w-3 rounded-full bg-gold animate-ping" />
            </span>
            <div className="min-w-0">
              <div className="truncate font-extrabold text-primary">
                {newOrders?.unread} طلب جديد خلال آخر 24 ساعة
              </div>
              <div className="truncate text-xs text-muted-foreground">
                يُخصم العدد فور فتح الطلب — اضغط للانتقال إلى «طلبات اليوم»
              </div>
            </div>
          </div>
          <span className="shrink-0 text-xs font-bold text-primary flex items-center gap-1">
            فتح الطلبات <ArrowLeft className="w-3.5 h-3.5" />
          </span>
        </Link>
      )}

      {/* 2) الجداول الثلاثة الرئيسية — صفّان مرئيان لكل جدول مع تمرير داخلي */}
      <div className="grid gap-3 lg:grid-cols-3">
        <Panel
          title="أحدث الطلبات"
          icon={<ClipboardList className="w-4 h-4 text-primary" />}
          to="/admin/orders"
        >
          {(recent ?? []).length === 0
            ? <Empty label="لا توجد طلبات" />
            : (recent ?? []).map((o: any) => (
              <Link
                key={o.id}
                to="/admin/order/$id"
                params={{ id: o.id }}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-3 hover:bg-muted/50 transition"
              >
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-semibold">#{o.order_number} — {o.profiles?.full_name}</div>
                  <div className="truncate text-[11px] text-muted-foreground">
                    {o.profiles?.shop_name || "-"} · {new Date(o.created_at).toLocaleString("ar")}
                  </div>
                </div>
                <div className="shrink-0 text-[13px] font-bold text-primary">{formatMoney(o.total)}</div>
              </Link>
            ))}
        </Panel>

        {can("ai.view") && (
          <Panel
            title="تنبيهات الذكاء الاصطناعي"
            icon={<Brain className="w-4 h-4 text-primary" />}
            to="/admin/ai/alerts"
          >
            {(aiAlerts ?? []).length === 0
              ? <Empty label="لا توجد تنبيهات" />
              : (aiAlerts ?? []).map((a: any) => (
                <div key={a.id} className="p-3">
                  <div className="truncate text-[13px] font-semibold">{a.title}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {a.severity} · {new Date(a.created_at).toLocaleDateString("ar")}
                  </div>
                </div>
              ))}
          </Panel>
        )}

        <div className="rounded-2xl border bg-card overflow-hidden">
          <div className="max-h-[13.5rem] overflow-y-auto p-3">
            <QuickEditPanel />
          </div>
        </div>
      </div>

      {/* 3) المربعات الإحصائية المصغرة */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2">
        <Link to="/admin/customers"><Stat label="العملاء" value={stats?.customersCount ?? 0} icon={<Users className="w-4 h-4" />} /></Link>
        <Link to="/admin/catalog"><Stat label="المنتجات" value={stats?.productsCount ?? 0} icon={<Package className="w-4 h-4" />} /></Link>
        <Link to="/admin/orders"><Stat label="الطلبات" value={stats?.ordersCount ?? 0} icon={<ClipboardList className="w-4 h-4" />} /></Link>
        <Link to="/admin/reports"><Stat label="المبيعات" value={formatMoney(stats?.revenue ?? 0)} icon={<DollarSign className="w-4 h-4" />} /></Link>
        <Link to="/admin/orders"><Stat label="طلبات قيد المعالجة" value={ops?.pending ?? 0} icon={<ClipboardList className="w-4 h-4" />} tone="warn" /></Link>
        <Link to="/admin/catalog"><Stat label="أصناف منخفضة المخزون" value={ops?.lowStock ?? 0} icon={<Boxes className="w-4 h-4" />} tone="warn" /></Link>
        <Link to="/admin/orders" hash="today-orders"><Stat label="طلبات جديدة غير مقروءة" value={newOrders?.unread ?? 0} icon={<BellRing className="w-4 h-4" />} tone="warn" /></Link>
        <Link to="/admin/notifications"><Stat label="رسائل غير مقروءة" value={ops?.unread ?? 0} icon={<Bell className="w-4 h-4" />} /></Link>
      </div>

      {/* 4) تصنيفات الأقسام الرئيسية — مع خيار إعادة الترتيب التلقائي */}
      <section className="space-y-2">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <h2 className="truncate text-sm font-bold">أقسام النظام</h2>
          <button
            type="button"
            onClick={() => { const v = !adaptive; setAdaptive(v); setAdaptiveOrderEnabled(v); }}
            aria-pressed={adaptive}
            className={`shrink-0 rounded-full border px-3 min-h-9 text-[11px] font-bold transition ${
              adaptive ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted"
            }`}
          >
            الترتيب حسب الأكثر استخدامًا: {adaptive ? "مفعّل" : "متوقف"}
          </button>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {adaptiveGroups.map((g) => {
            const Icon = g.module.icon;
            const pages = adaptive ? sortByUsage(g.pages, (p) => p.route, usage) : g.pages;
            return (
              <div key={g.module.id} className="bg-card border rounded-2xl p-4">
                <div className="font-bold flex items-center gap-2 mb-2"><Icon className="w-4 h-4 text-primary" /> {g.module.name}</div>
                <div className="flex flex-wrap gap-1.5">
                  {pages.map((p) => (
                    <Link
                      key={p.route}
                      to={p.route as any}
                      onClick={() => trackUsage(p.route)}
                      className="text-[11px] font-semibold rounded-full border px-2.5 py-1 hover:bg-muted transition"
                    >
                      {p.name}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/** بطاقة جدول مصغّرة — صفّان مرئيان مع شريط تمرير داخلي. */
function Panel({
  title, icon, to, children,
}: { title: string; icon: React.ReactNode; to: string; children: React.ReactNode }) {
  return (
    <div className="bg-card border rounded-2xl overflow-hidden flex flex-col">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b p-3">
        <span className="min-w-0 truncate text-sm font-bold flex items-center gap-2">{icon}{title}</span>
        <Link to={to as any} className="shrink-0 text-[11px] font-semibold text-primary flex items-center gap-1">
          عرض الكل <ArrowLeft className="w-3.5 h-3.5" />
        </Link>
      </div>
      <div className="divide-y max-h-[10.5rem] overflow-y-auto">{children}</div>
    </div>
  );
}

function Empty({ label }: { label: string }) {
  return <div className="p-6 text-center text-muted-foreground text-xs">{label}</div>;
}

function Stat({ label, value, icon, tone }: { label: string; value: React.ReactNode; icon: React.ReactNode; tone?: "warn" }) {
  return (
    <div className="bg-card border rounded-xl p-2.5 shadow-card h-full hover:shadow-lg hover:border-primary/40 transition">
      <div className="text-muted-foreground text-[11px] flex items-center gap-1.5 min-w-0"><span className="shrink-0">{icon}</span><span className="truncate">{label}</span></div>
      <div className={`text-lg font-extrabold mt-0.5 truncate ${tone === "warn" ? "text-amber-600" : "text-primary"}`}>{value}</div>
    </div>
  );
}

