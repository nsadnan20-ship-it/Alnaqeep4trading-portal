import { createFileRoute } from "@tanstack/react-router";
import { guardSensitive } from "@/lib/offline/guards";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, type AppRole } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import { toast } from "sonner";
import {
  EMPLOYEE_ROLES, LEGACY_ROLES, ROLES, employeePermissionMatrix,
} from "@/lib/registry/permissions";
import { Shield, Search, UserCog, CheckCircle2, XCircle, Archive, RotateCcw, Grid3X3, Users } from "lucide-react";

export const Route = createFileRoute("/admin/users")({
  head: () => ({
    meta: [
      { title: "الموظفون والصلاحيات | بوابة العامري الذكية" },
      { name: "description", content: "إدارة أدوار الموظفين ومصفوفة الصلاحيات: مدير النظام، المحاسب، المبيعات، أمين المخازن، المبرمج." },
    ],
  }),
  component: UsersPage,
});

/** أدوار الموظفين فقط — فئات العملاء (السعر الأساسي/جملة/تجزئة) تُدار في شاشة العملاء ولا علاقة لها بالصلاحيات */
const EMPLOYEE_ROLE_DEFS = EMPLOYEE_ROLES.map((r) => ({ value: r, label: ROLES[r].label, desc: ROLES[r].description }));
const LEGACY_ROLE_DEFS = LEGACY_ROLES.map((r) => ({ value: r, label: `${ROLES[r].label} (قديم)`, desc: ROLES[r].description }));

function UsersPage() {
  const { isSystemAdmin } = useAuth();
  const { can } = usePermissions();
  const canAccess = can("users.manage");
  const isAdmin = can("users.roles.manage");
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [showAllAccounts, setShowAllAccounts] = useState(false);
  const [tab, setTab] = useState<"staff" | "matrix">("staff");

  const { data, isLoading } = useQuery({
    queryKey: ["admin-users", showArchived],
    enabled: !!canAccess,
    queryFn: async () => {
      const q1 = supabase.from("profiles")
        .select("id, full_name, shop_name, phone, is_approved, is_active, archived_at, created_at")
        .order("created_at", { ascending: false });
      const { data: profs } = showArchived ? await q1 : await q1.is("archived_at", null);
      const { data: allRoles } = await supabase.from("user_roles").select("user_id, role");
      const rolesByUser = new Map<string, AppRole[]>();
      (allRoles ?? []).forEach((r: any) => {
        const arr = rolesByUser.get(r.user_id) ?? [];
        arr.push(r.role);
        rolesByUser.set(r.user_id, arr);
      });
      return (profs ?? []).map((p: any) => ({ ...p, roles: (rolesByUser.get(p.id) ?? []) as AppRole[] }));
    },
  });

  const staffOnly = useMemo(
    () => (data ?? []).filter((u) => u.roles.some((r: AppRole) => r !== "customer")),
    [data],
  );

  const filtered = useMemo(() => {
    const base = showAllAccounts ? (data ?? []) : staffOnly;
    const s = q.trim().toLowerCase();
    if (!s) return base;
    return base.filter((u) =>
      (u.full_name ?? "").toLowerCase().includes(s) ||
      (u.shop_name ?? "").toLowerCase().includes(s) ||
      (u.phone ?? "").toLowerCase().includes(s),
    );
  }, [data, staffOnly, showAllAccounts, q]);

  const toggleRole = async (userId: string, role: AppRole, has: boolean) => {
    if (!guardSensitive("permissions.update")) return;
    if (role === "system_admin" && !isSystemAdmin) {
      toast.error("منح صلاحية مدير النظام يتم فقط من مدير نظام آخر");
      return;
    }
    if (has) {
      const { error } = await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", role as any);
      if (error) return toast.error(error.message);
      toast.success("تم السحب");
    } else {
      const { error } = await supabase.from("user_roles").insert({ user_id: userId, role: role as any });
      if (error) return toast.error(error.message);
      toast.success("تم المنح");
    }
    qc.invalidateQueries({ queryKey: ["admin-users"] });
  };

  const setApproved = async (userId: string, approved: boolean) => {
    const { error } = await supabase.from("profiles").update({ is_approved: approved }).eq("id", userId);
    if (error) return toast.error(error.message);
    toast.success(approved ? "تم اعتماد الحساب" : "تم إيقاف الاعتماد");
    qc.invalidateQueries({ queryKey: ["admin-users"] });
  };

  const setActive = async (userId: string, active: boolean) => {
    const { error } = await supabase.from("profiles").update({ is_active: active }).eq("id", userId);
    if (error) return toast.error(error.message);
    toast.success(active ? "تم تفعيل الحساب" : "تم تعطيل الحساب");
    qc.invalidateQueries({ queryKey: ["admin-users"] });
  };

  const archiveUser = async (userId: string, name: string) => {
    const reason = prompt(`أرشفة حساب "${name}" (تعطيل + إخفاء + سحب الأدوار). سبب الأرشفة (اختياري):`, "");
    if (reason === null) return;
    const { error } = await supabase.rpc("archive_user", { _user_id: userId, _reason: reason || undefined });
    if (error) return toast.error(error.message);
    toast.success("تمت الأرشفة");
    qc.invalidateQueries({ queryKey: ["admin-users"] });
  };

  const restoreUser = async (userId: string) => {
    const { error } = await supabase.rpc("restore_user", { _user_id: userId });
    if (error) return toast.error(error.message);
    toast.success("تم استعادة الحساب");
    qc.invalidateQueries({ queryKey: ["admin-users"] });
  };

  if (!canAccess) {
    return <div className="p-6 text-center text-muted-foreground">هذه الصفحة متاحة للمديرين ومسؤول العملاء فقط</div>;
  }

  return (
    <div className="space-y-4" dir="rtl">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-primary" />
          <h2 className="text-xl font-extrabold">الموظفون والصلاحيات</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-semibold flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
            إظهار المؤرشفين
          </label>
          <label className="text-xs font-semibold flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={showAllAccounts} onChange={(e) => setShowAllAccounts(e.target.checked)} />
            إظهار الحسابات بلا دور (لإسناد دور موظف)
          </label>
          <div className="relative">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="بحث..."
              className="pr-9 pl-3 h-10 rounded-lg border bg-background w-56 text-sm"
            />
          </div>
        </div>
      </div>

      <div className="flex gap-2">
        <button onClick={() => setTab("staff")}
          className={`h-9 px-3 rounded-full text-xs font-bold border flex items-center gap-1 ${tab === "staff" ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted"}`}>
          <Users className="w-3.5 h-3.5" /> الموظفون
        </button>
        <button onClick={() => setTab("matrix")}
          className={`h-9 px-3 rounded-full text-xs font-bold border flex items-center gap-1 ${tab === "matrix" ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted"}`}>
          <Grid3X3 className="w-3.5 h-3.5" /> مصفوفة الصلاحيات
        </button>
      </div>

      <div className="rounded-xl border bg-card p-3 text-xs text-muted-foreground flex items-start gap-2">
        <UserCog className="w-4 h-4 shrink-0 mt-0.5" />
        <div>
          هذه الشاشة لأدوار <b>الموظفين</b> فقط. فئات العملاء (السعر الأساسي · جملة · تجزئة) تُدار من شاشة <b>العملاء</b> وليست جزءًا من الصلاحيات.
          حذف المستخدمين معطّل نهائياً حفاظاً على سجل الطلبات — استخدم <b>الأرشفة</b>.
        </div>
      </div>

      {tab === "matrix" ? (
        <PermissionMatrix />
      ) : isLoading ? (
        <div className="p-10 text-center text-muted-foreground">جارٍ التحميل...</div>
      ) : (
        <div className="space-y-3">
          {filtered.map((u) => {
            const legacyHeld = LEGACY_ROLE_DEFS.filter((r) => u.roles.includes(r.value));
            return (
              <div key={u.id} className={`rounded-xl border bg-card p-4 shadow-sm ${u.archived_at ? "opacity-70 border-dashed" : ""}`}>
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <div className="font-bold text-base">{u.full_name || "بدون اسم"}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {u.phone} {u.shop_name ? `• ${u.shop_name}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    {u.archived_at && (
                      <span className="px-2 py-1 rounded-full font-semibold bg-slate-200 text-slate-700">مؤرشف</span>
                    )}
                    <span className={`px-2 py-1 rounded-full font-semibold ${u.is_approved ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
                      {u.is_approved ? "معتمد" : "بانتظار الاعتماد"}
                    </span>
                    <span className={`px-2 py-1 rounded-full font-semibold ${u.is_active ? "bg-blue-100 text-blue-700" : "bg-red-100 text-red-700"}`}>
                      {u.is_active ? "مفعل" : "معطل"}
                    </span>
                  </div>
                </div>

                {isAdmin && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {[...EMPLOYEE_ROLE_DEFS, ...legacyHeld].map((r) => {
                      const has = u.roles.includes(r.value);
                      const locked = (r.value === "system_admin" && !isSystemAdmin) || !!u.archived_at;
                      return (
                        <button
                          key={r.value}
                          disabled={locked}
                          onClick={() => toggleRole(u.id, r.value, has)}
                          title={r.desc + (locked && r.value === "system_admin" ? " — يتطلب مدير نظام" : "")}
                          className={`text-xs font-semibold px-3 h-8 rounded-full border transition ${
                            has ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted"
                          } ${locked ? "opacity-40 cursor-not-allowed" : ""}`}
                        >
                          {r.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t">
                  {!u.archived_at && !u.is_approved && (
                    <button onClick={() => setApproved(u.id, true)} className="text-xs font-semibold px-3 h-8 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> اعتماد
                    </button>
                  )}
                  {!u.archived_at && u.is_approved && (
                    <button onClick={() => setApproved(u.id, false)} className="text-xs font-semibold px-3 h-8 rounded-lg border hover:bg-muted flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5" /> إلغاء الاعتماد
                    </button>
                  )}
                  {!u.archived_at && (
                    <button onClick={() => setActive(u.id, !u.is_active)} className="text-xs font-semibold px-3 h-8 rounded-lg border hover:bg-muted">
                      {u.is_active ? "تعطيل الحساب" : "تفعيل الحساب"}
                    </button>
                  )}
                  {!u.archived_at && (
                    <button onClick={() => archiveUser(u.id, u.full_name)} className="text-xs font-semibold px-3 h-8 rounded-lg border border-amber-300 text-amber-800 hover:bg-amber-50 flex items-center gap-1 mr-auto">
                      <Archive className="w-3.5 h-3.5" /> أرشفة
                    </button>
                  )}
                  {u.archived_at && isAdmin && (
                    <button onClick={() => restoreUser(u.id)} className="text-xs font-semibold px-3 h-8 rounded-lg border border-emerald-300 text-emerald-800 hover:bg-emerald-50 flex items-center gap-1 mr-auto">
                      <RotateCcw className="w-3.5 h-3.5" /> استعادة
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="p-10 text-center text-muted-foreground text-sm">لا يوجد موظفون مطابقون</div>
          )}
        </div>
      )}
    </div>
  );
}

/** مصفوفة الصلاحيات: الأدوار الوظيفية الخمسة × كل صلاحيات النظام */
function PermissionMatrix() {
  const { roles, rows } = useMemo(() => employeePermissionMatrix(), []);
  const [q, setQ] = useState("");
  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => r.label.toLowerCase().includes(s) || r.permission.toLowerCase().includes(s)) : rows;
  }, [rows, q]);

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث في الصلاحيات..."
          className="pr-9 pl-3 h-10 rounded-lg border bg-background w-full text-sm" />
      </div>
      <div className="rounded-2xl border bg-card overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted/50 text-muted-foreground sticky top-0">
            <tr>
              <th className="p-2 text-right font-semibold">الصلاحية</th>
              {roles.map((r) => <th key={r.role} className="p-2 font-semibold whitespace-nowrap">{r.label}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y">
            {visible.map((row) => (
              <tr key={row.permission}>
                <td className="p-2">
                  {row.label}
                  <div className="text-[10px] text-muted-foreground" dir="ltr">{row.permission}</div>
                </td>
                {roles.map((r) => (
                  <td key={r.role} className="p-2 text-center">
                    {row.allowed[r.role]
                      ? <CheckCircle2 className="w-4 h-4 text-emerald-600 inline" />
                      : <XCircle className="w-4 h-4 text-muted-foreground/40 inline" />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-muted-foreground">
        المصفوفة مشتقة من السجل المركزي للصلاحيات، والتنفيذ النهائي يتم على مستوى قاعدة البيانات (RLS و require_permission).
      </p>
    </div>
  );
}
