import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  const { user, loading, isAdmin } = useAuth();
  if (loading) return <div className="flex min-h-screen items-center justify-center text-muted-foreground">جارٍ التحميل...</div>;
  // حسابات الإدارة (admin / system_admin) تدخل مباشرة إلى لوحة التحكم.
  if (user) return <Navigate to={isAdmin ? "/admin" : "/shop"} replace />;
  return <Navigate to="/auth" replace />;
}
