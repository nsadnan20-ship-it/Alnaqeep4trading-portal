import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { claimActiveSession, isSessionStillActive } from "@/lib/single-session";
import { toast } from "sonner";

export type Tier = "wholesale_wholesale" | "wholesale" | "retail";
export type AppRole = "customer" | "admin" | "system_admin" | "manager" | "warehouse" | "accountant" | "customer_manager" | "sales" | "developer";

export interface Profile {
  id: string;
  full_name: string;
  shop_name: string | null;
  phone: string;
  customer_code?: string | null;
  tier: Tier;
  is_active: boolean;
}

interface AuthCtx {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  roles: AppRole[];
  isAdmin: boolean;
  isSystemAdmin: boolean;
  isStaff: boolean;
  canEditPrices: boolean;
  canEditStock: boolean;
  canManageOrders: boolean;
  canManageCustomers: boolean;
  canViewReports: boolean;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);

  const loadProfile = async (uid: string) => {
    const [{ data: p }, { data: rs }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", uid),
    ]);
    setProfile((p as Profile | null) ?? null);
    setRoles(((rs ?? []).map((r: any) => r.role)) as AppRole[]);
  };

  useEffect(() => {
    let active = true;
    const bootstrapTimeout = window.setTimeout(() => {
      if (active) setLoading(false);
    }, 10_000);
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, s) => {
      if (!active) return;
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) {
        setTimeout(() => loadProfile(s.user.id), 0);
      } else {
        setProfile(null);
        setRoles([]);
      }
    });
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      if (data.session?.user) loadProfile(data.session.user.id).finally(() => setLoading(false));
      else setLoading(false);
    }).catch(() => {
      if (active) setLoading(false);
    }).finally(() => window.clearTimeout(bootstrapTimeout));
    return () => {
      active = false;
      window.clearTimeout(bootstrapTimeout);
      sub.subscription.unsubscribe();
    };
  }, []);

  // جلسة واحدة نشطة: المطالبة عند الدخول ثم تحقق دوري وإخراج الجهاز القديم.
  useEffect(() => {
    if (!user) return;
    let stopped = false;
    let misses = 0; // لا نُخرج المستخدم إلا بعد تأكيدين متتاليين
    void claimActiveSession();
    const check = async () => {
      if (stopped) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const ok = await isSessionStillActive(user.id);
      if (ok) { misses = 0; return; }
      misses += 1;
      if (misses < 2 || stopped) return;
      stopped = true;
      toast.error("تم تسجيل الدخول من جهاز آخر، وتم إنهاء هذه الجلسة.");
      await supabase.auth.signOut();
    };
    const t = setInterval(check, 120_000);
    return () => { stopped = true; clearInterval(t); };
  }, [user?.id]);

  const signOut = async () => { await supabase.auth.signOut(); };
  const refreshProfile = async () => { if (user) await loadProfile(user.id); };

  const has = (r: AppRole) => roles.includes(r);
  const isSystemAdmin = has("system_admin");
  const isAdmin = has("admin") || isSystemAdmin;
  const isStaff = isAdmin || has("manager") || has("warehouse") || has("accountant");
  const canEditPrices = isAdmin;
  const canEditStock = isAdmin || has("warehouse");
  const canManageOrders = isAdmin || has("manager");
  const canManageCustomers = isAdmin || has("customer_manager");
  const canViewReports = isStaff;

  return (
    <Ctx.Provider value={{
      user, session, profile, roles,
      isAdmin, isSystemAdmin, isStaff,
      canEditPrices, canEditStock, canManageOrders, canManageCustomers, canViewReports,
      loading, signOut, refreshProfile,
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be inside AuthProvider");
  return c;
}
