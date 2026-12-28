import { createFileRoute, Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRealtime } from "@/lib/realtime/channel";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { playBeep, showDesktopNotification, requestNotificationPermission, getDesktopEnabled } from "@/lib/admin-alerts";
import { ArrowRight } from "lucide-react";
import { AdminGlobalSearch } from "@/components/AdminGlobalSearch";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";
import { QuickActions } from "@/components/admin/QuickActions";
import { usePermissions } from "@/hooks/use-permissions";
import { useOutboxWorker } from "@/lib/platform/use-outbox-worker";



export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "لوحة التحكم | بوابة العامري" }] }),
  component: AdminLayout,
});

function AdminLayout() {
  const { user, isAdmin, isStaff, canManageCustomers, loading } = useAuth();
  const { navGroups } = usePermissions();


  // عامل الطوابير: يستهلك صندوق الأحداث الموحد أثناء جلسة الموظف
  useOutboxWorker(!!user && !!isStaff);

  const nav = useNavigate();
  const loc = useLocation();
  const qc = useQueryClient();

  useEffect(() => {
    if (loading) return;
    if (!user) nav({ to: "/auth", replace: true });
    else if (!isStaff) nav({ to: "/shop", replace: true });
  }, [user, isStaff, loading, nav]);

  const { data: unread } = useQuery({
    queryKey: ["admin-unread"],
    enabled: !!user && !!isAdmin,
    refetchInterval: 60000,
    queryFn: async () => {
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("audience", "admin")
        .is("read_at", null);
      return count ?? 0;
    },
  });

  const { data: pendingCount } = useQuery({
    queryKey: ["admin-pending-orders"],
    enabled: !!user && !!isAdmin,
    refetchInterval: 60000,
    queryFn: async () => {
      const { count } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .in("status", ["pending", "reviewing"]);
      return count ?? 0;
    },
  });

  const { data: deviceRequests } = useQuery({
    queryKey: ["admin-device-requests-count"],
    enabled: !!user && (!!isAdmin || !!canManageCustomers),
    refetchInterval: 60000,
    queryFn: async () => {
      const { count } = await supabase
        .from("device_change_requests" as any)
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");
      return count ?? 0;
    },
  });

  // Ask for desktop notification permission once if enabled
  useEffect(() => {
    if (!isAdmin) return;
    if (getDesktopEnabled()) { void requestNotificationPermission(); }
  }, [isAdmin]);

  // الطباعة مسموحة داخل لوحة الإدارة فقط (الفواتير)، وممنوعة على شاشات العميل.
  useEffect(() => {
    let off: (() => void) | undefined;
    import("@/lib/screen-guard").then(({ setPrintAllowed }) => {
      setPrintAllowed(true);
      off = () => setPrintAllowed(false);
    });
    return () => { off?.(); };
  }, []);


  // Realtime: new order → toast + sound + desktop notification + refresh counts
  useRealtime(isAdmin ? "admin-live" : null, [
    { event: "INSERT", table: "orders" },
    { table: "notifications" },
  ], (payload) => {
    const row = (payload as { table?: string; new?: Record<string, unknown> } | undefined)?.new;
    const table = (payload as { table?: string } | undefined)?.table;
    if (table === "notifications") {
      qc.invalidateQueries({ queryKey: ["admin-unread"] });
      return;
    }
    const code = (row?.["order_code"] as string) || "#" + String(row?.["order_number"] ?? "");
    toast.success(`طلب جديد ${code}`);
    playBeep();
    showDesktopNotification(
      "طلب جديد",
      `وصل طلب جديد ${code} — اضغط لعرض التفاصيل`,
      () => { window.location.href = `/admin/order/${row?.["id"]}`; },
    );
    qc.invalidateQueries({ queryKey: ["admin-pending-orders"] });
    qc.invalidateQueries({ queryKey: ["admin-orders"] });
  }, [isAdmin, qc]);

  if (loading || !user || !isStaff) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">جارٍ التحقق...</div>;
  }

  // القائمة الجانبية مبنية تلقائيًا من سجل الوحدات/الصفحات المركزي + الصلاحيات المركزية.
  const badges: Record<string, number> = {
    pendingOrders: pendingCount ?? 0,
    unreadNotifications: unread ?? 0,
    deviceRequests: deviceRequests ?? 0,
  };

  const isActive = (route: string, exact?: boolean) =>
    exact ? loc.pathname === route : loc.pathname === route || loc.pathname.startsWith(route + "/");

  return (
    <div className="admin-shell min-h-screen bg-background" dir="rtl">
      <header className="bg-hero-gradient text-primary-foreground sticky top-0 z-30 shadow-soft">
        <div className="max-w-[1600px] mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <h1 className="font-extrabold text-lg tracking-tight">لوحة التحكم</h1>
          <div className="flex items-center gap-2">
            <AdminGlobalSearch />
            <Link to="/shop" className="text-sm bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-full flex items-center gap-1">
              <ArrowRight className="w-4 h-4" /> عودة للمتجر
            </Link>
          </div>
        </div>
      </header>
      <div className="max-w-[1600px] mx-auto flex flex-col lg:flex-row gap-4 p-4">
        {/* القائمة الجانبية: بطاقات لكل وحدة والأقسام الفرعية في شبكة عمودين */}
        <aside className="lg:w-80 shrink-0">
          <nav aria-label="أقسام لوحة التحكم" className="flex flex-col gap-3">
            {navGroups.map((group) => {
              const groupActive = group.pages.some((p) => isActive(p.route, p.exact));
              const GroupIcon = group.module.icon;
              const groupBadge = group.pages.reduce((s, p) => s + (p.badge ? badges[p.badge] ?? 0 : 0), 0);
              return (
                <section
                  key={group.module.id}
                  title={group.module.description}
                  className="relative rounded-2xl border border-border/60 bg-card overflow-hidden shadow-card"
                >
                  {groupBadge > 0 && (
                    <span className="absolute top-2 right-2 z-10 text-[10px] font-bold rounded-full px-1.5 min-w-5 h-5 flex items-center justify-center bg-destructive text-destructive-foreground">
                      {groupBadge > 99 ? "99+" : groupBadge}
                    </span>
                  )}

                  {/* عنوان الوحدة — عرض كامل */}
                  <header
                    className={`flex w-full items-center justify-end gap-3 px-4 py-3 ${
                      groupActive ? "bg-hero-gradient text-primary-foreground" : "bg-muted/50 text-brand-900"
                    }`}
                  >
                    <span className="min-w-0 truncate text-base font-extrabold tracking-tight">{group.module.name}</span>
                    <span
                      className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${
                        groupActive ? "bg-white/20 text-primary-foreground" : "bg-card text-primary"
                      }`}
                    >
                      <GroupIcon className="w-5 h-5" />
                    </span>
                  </header>

                  {/* الأقسام الفرعية — شبكة عمودين ثابتة */}
                  <div className="grid grid-cols-2 gap-2 p-3">
                    {group.pages.map((p) => {
                      const active = isActive(p.route, p.exact);
                      const Icon = p.icon;
                      const badge = p.badge ? badges[p.badge] ?? 0 : 0;
                      return (
                        <Link
                          key={p.route}
                          to={p.route as any}
                          title={p.description}
                          className={`flex min-w-0 items-center justify-end gap-2 rounded-xl px-3 h-11 text-[13px] font-bold transition ${
                            active
                              ? "bg-hero-gradient text-primary-foreground shadow-card"
                              : "bg-muted/40 text-foreground hover:bg-muted"
                          }`}
                        >
                          {badge > 0 && (
                            <span className={`shrink-0 text-[10px] font-bold rounded-full px-1.5 min-w-5 h-5 flex items-center justify-center ${active ? "bg-white/25 text-white" : "bg-destructive text-destructive-foreground"}`}>
                              {badge > 99 ? "99+" : badge}
                            </span>
                          )}
                          <span className="min-w-0 flex-1 truncate text-right">{p.name}</span>
                          <Icon className={`w-4 h-4 shrink-0 ${active ? "" : "text-primary"}`} />
                        </Link>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </nav>
        </aside>

        <main className="flex-1 min-w-0">
          <AdminBreadcrumb />
          <div className="mb-3"><QuickActions /></div>
          <Outlet />
        </main>

      </div>
    </div>
  );

}
