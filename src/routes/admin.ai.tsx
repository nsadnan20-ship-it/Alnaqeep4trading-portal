import { createFileRoute, Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import { Brain, Upload, BarChart3, Bell, ListChecks, MessageSquare, ArrowRight, Gauge, PackageSearch, TrendingUp, BookOpen, Cpu, Settings, Shield } from "lucide-react";
import { AdminGlobalSearch } from "@/components/AdminGlobalSearch";

export const Route = createFileRoute("/admin/ai")({
  head: () => ({ meta: [{ title: "الذكاء الاصطناعي | بوابة العامري الذكية" }] }),
  component: AiLayout,
});

function AiLayout() {
  const { user, loading } = useAuth();
  // مصدر واحد للصلاحية: السجل المركزي (وليس فحص الدور يدويًا)
  const { can } = usePermissions();
  const isStrictAdmin = can("ai.view");
  const nav = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    if (loading) return;
    if (!user) nav({ to: "/auth", replace: true });
    else if (!isStrictAdmin) nav({ to: "/admin", replace: true });
  }, [user, isStrictAdmin, loading, nav]);

  // تحديث الطبقة التحليلية من الحركة التشغيلية عند فتح منصة الذكاء.
  useEffect(() => {
    if (loading || !user || !isStrictAdmin) return;
    import("@/lib/ai/ops-sync").then(({ refreshAiSnapshotsThrottled }) => refreshAiSnapshotsThrottled());
  }, [user, isStrictAdmin, loading]);

  if (loading || !user || !isStrictAdmin) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">جارٍ التحقق...</div>;
  }

  const tabs = [
    { to: "/admin/ai", label: "اللوحة الذكية", icon: Brain, exact: true, perm: "ai.view" as const },
    { to: "/admin/ai/sync", label: "مزامنة أونكس برو", icon: Upload, perm: "ai.view" as const },
    { to: "/admin/ai/stock-sync", label: "مزامنة مخزون الأصناف (تجريبي)", icon: PackageSearch, perm: "ai.view" as const },
    { to: "/admin/ai/executive", label: "التحليل التنفيذي", icon: Gauge, perm: "ai.view" as const },
    { to: "/admin/ai/insights", label: "التوصيات والتنبؤات", icon: TrendingUp, perm: "ai.insights.view" as const },
    { to: "/admin/ai/reports", label: "التقارير الذكية", icon: BarChart3, perm: "ai.view" as const },
    { to: "/admin/ai/alerts", label: "التنبيهات", icon: Bell, perm: "ai.view" as const },
    { to: "/admin/ai/tasks", label: "المهام", icon: ListChecks, perm: "ai.view" as const },
    { to: "/admin/ai/assistant", label: "المساعد الذكي", icon: MessageSquare, perm: "ai.view" as const },
    { to: "/admin/ai/prompts", label: "مكتبة الأوامر", icon: BookOpen, perm: "ai.prompts.manage" as const },
    { to: "/admin/ai/models", label: "إدارة النماذج", icon: Cpu, perm: "ai.models.manage" as const },
    { to: "/admin/ai/settings", label: "إعدادات الذكاء", icon: Settings, perm: "ai.settings.manage" as const },
    { to: "/admin/ai/audit", label: "تدقيق الذكاء", icon: Shield, perm: "ai.audit.view" as const },
  ].filter((t) => can(t.perm));


  return (
    <div className="min-h-screen bg-background" dir="rtl">
      <header className="bg-gradient-to-l from-indigo-700 via-purple-700 to-fuchsia-700 text-white sticky top-0 z-30 shadow-soft print:hidden">
        <div className="max-w-[1600px] mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <h1 className="font-extrabold text-lg flex items-center gap-2"><Brain className="w-5 h-5" /> الذكاء الاصطناعي — الطلبات والمخزون والأسعار والعملاء</h1>
          <div className="flex items-center gap-2">
            <AdminGlobalSearch />
            <Link to="/admin" className="text-sm bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-full flex items-center gap-1">
              <ArrowRight className="w-4 h-4" /> عودة للوحة التحكم
            </Link>
          </div>
        </div>
      </header>
      <div className="max-w-[1600px] mx-auto flex flex-col md:flex-row gap-4 p-4">
        <aside className="md:w-56 shrink-0 print:hidden">
          <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible md:sticky md:top-20">
            {tabs.map(({ to, label, icon: Icon, exact }) => {
              const active = exact ? loc.pathname === to : loc.pathname === to || loc.pathname.startsWith(to + "/");
              return (
                <Link key={to} to={to as any} className={`shrink-0 flex items-center gap-2 px-3 h-11 rounded-lg font-semibold text-[15px] transition ${active ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
                  <Icon className="w-4 h-4" /> <span className="flex-1">{label}</span>
                </Link>
              );
            })}
          </nav>
        </aside>
        <main className="flex-1 min-w-0"><Outlet /></main>
      </div>
    </div>
  );
}
