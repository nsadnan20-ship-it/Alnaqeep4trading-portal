import { createFileRoute, Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import { Wrench, MessageSquare, GitPullRequest, Settings as SettingsIcon, ShieldCheck, ArrowRight, ClipboardList } from "lucide-react";
import { AdminGlobalSearch } from "@/components/AdminGlobalSearch";

export const Route = createFileRoute("/admin/dev-ai")({
  head: () => ({ meta: [{ title: "منصة الذكاء الاصطناعي للمطور | بوابة العامري" }] }),
  component: DevAiLayout,
});

function DevAiLayout() {
  const { user, loading } = useAuth();
  const { can } = usePermissions();
  const isAdmin = can("devai.view");
  const nav = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    if (loading) return;
    if (!user) nav({ to: "/auth", replace: true });
    else if (!isAdmin) nav({ to: "/admin", replace: true });
  }, [user, isAdmin, loading, nav]);

  if (loading || !user || !isAdmin) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">جارٍ التحقق...</div>;
  }

  const tabs = [
    { to: "/admin/dev-ai", label: "المساعد البرمجي", icon: MessageSquare, exact: true },
    { to: "/admin/dev-ai/patches", label: "التعديلات المقترحة", icon: ClipboardList },
    { to: "/admin/dev-ai/audit", label: "سجل التدقيق", icon: ShieldCheck },
    { to: "/admin/dev-ai/settings", label: "الإعدادات وGitHub", icon: SettingsIcon },
  ];

  return (
    <div className="min-h-screen bg-background" dir="rtl">
      <header className="bg-gradient-to-l from-slate-800 via-slate-900 to-black text-white sticky top-0 z-30 shadow-soft print:hidden">
        <div className="max-w-[1600px] mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <h1 className="font-extrabold text-lg flex items-center gap-2">
            <Wrench className="w-5 h-5" /> منصة الذكاء الاصطناعي للمطور
          </h1>
          <div className="flex items-center gap-2">
            <AdminGlobalSearch />
            <Link to="/admin" className="text-sm bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-full flex items-center gap-1">
              <ArrowRight className="w-4 h-4" /> عودة للوحة التحكم
            </Link>
          </div>
        </div>
      </header>
      <div className="max-w-[1600px] mx-auto flex flex-col md:flex-row gap-4 p-4">
        <aside className="md:w-60 shrink-0 print:hidden">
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
          <div className="mt-4 p-3 rounded-lg border bg-amber-50 text-amber-900 text-xs leading-relaxed">
            <div className="font-bold mb-1 flex items-center gap-1"><GitPullRequest className="w-3 h-3" /> سياسة الأمان</div>
            لا يقوم المساعد بتنفيذ أي تعديل مباشر على الإنتاج. كل اقتراح ينتظر موافقتك ويمر عبر Pull Request في GitHub.
          </div>
        </aside>
        <main className="flex-1 min-w-0"><Outlet /></main>
      </div>
    </div>
  );
}
