import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getDesktopEnabled, getSoundEnabled } from "@/lib/admin-alerts";
import { CheckCircle2, AlertTriangle, XCircle, RefreshCw, Database, Bell, MessageCircle, Mail, Shield, HardDrive } from "lucide-react";

export const Route = createFileRoute("/admin/health")({
  head: () => ({ meta: [{ title: "صحة النظام | بوابة العامري" }] }),
  component: HealthPage,
});

type HealthRow = { check_name: string; status: string; details: string };

function StatusIcon({ status }: { status: string }) {
  if (status === "OK") return <CheckCircle2 className="w-5 h-5 text-emerald-600" />;
  if (status === "WARN") return <AlertTriangle className="w-5 h-5 text-amber-500" />;
  if (status === "FAIL") return <XCircle className="w-5 h-5 text-red-600" />;
  return <RefreshCw className="w-5 h-5 text-muted-foreground" />;
}

function StatusBadge({ status }: { status: string }) {
  const cls =
    status === "OK" ? "bg-emerald-100 text-emerald-800" :
    status === "WARN" ? "bg-amber-100 text-amber-800" :
    status === "FAIL" ? "bg-red-100 text-red-800" :
    "bg-muted text-muted-foreground";
  const label = status === "OK" ? "سليم" : status === "WARN" ? "تحذير" : status === "FAIL" ? "خطأ" : "غير مفحوص";
  return <span className={`text-xs font-bold px-2 py-1 rounded-full ${cls}`}>{label}</span>;
}

function HealthPage() {
  const qc = useQueryClient();

  const { data: dbHealth, isLoading, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["system-health"],
    refetchInterval: 60000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("system_health_check");
      if (error) throw error;
      return (data ?? []) as HealthRow[];
    },
  });

  const { data: counts } = useQuery({
    queryKey: ["health-counts"],
    refetchInterval: 60000,
    queryFn: async () => {
      const [products, orders, customers, notifs] = await Promise.all([
        supabase.from("products").select("id", { count: "exact", head: true }).is("deleted_at", null),
        supabase.from("orders").select("id", { count: "exact", head: true }),
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
      ]);
      return {
        products: products.count ?? 0,
        orders: orders.count ?? 0,
        customers: customers.count ?? 0,
        unread: notifs.count ?? 0,
      };
    },
  });

  const anyFail = dbHealth?.some(r => r.status === "FAIL");
  const anyWarn = dbHealth?.some(r => r.status === "WARN");
  const overall = isLoading ? "UNKNOWN" : !dbHealth ? "FAIL" : anyFail ? "FAIL" : anyWarn ? "WARN" : "OK";

  // لا نعلن أي خدمة «سليمة» دون فحص فعلي قابل للإثبات.
  const services = [
    {
      name: "قاعدة البيانات",
      icon: Database,
      status: isLoading ? "UNKNOWN" : dbHealth ? "OK" : "FAIL",
      detail: isLoading ? "جارٍ تنفيذ الفحص الفعلي" : dbHealth ? "تم الاتصال وتنفيذ فحص الخادم" : "لم ينجح فحص الاتصال",
    },
    { name: "الإشعارات الفورية (Realtime)", icon: Bell, status: "UNKNOWN", detail: "لم يُنفّذ فحص اتصال مستقل في هذه الجلسة" },
    { name: "تنبيهات سطح المكتب", icon: Bell, status: getDesktopEnabled() ? "OK" : "WARN", detail: getDesktopEnabled() ? "مفعلة على هذا الجهاز" : "غير مفعلة على هذا الجهاز" },
    { name: "التنبيه الصوتي", icon: Bell, status: getSoundEnabled() ? "OK" : "WARN", detail: getSoundEnabled() ? "مفعل على هذا الجهاز" : "غير مفعل على هذا الجهاز" },
    { name: "الواتساب", icon: MessageCircle, status: "UNKNOWN", detail: "إعداد الرابط موجود؛ لم يُنفّذ اختبار تسليم رسالة" },
    { name: "البريد الإلكتروني", icon: Mail, status: "WARN", detail: "لم يتم إثبات مزود بريد مخصص أو اختبار التسليم" },
    { name: "التخزين (الصور)", icon: HardDrive, status: "UNKNOWN", detail: "لم يُنفّذ اختبار رفع وتنزيل في هذه الجلسة" },
    { name: "أمان الصلاحيات (RLS)", icon: Shield, status: "UNKNOWN", detail: "يتطلب فحص سياسات آليًا قبل اعتماده" },
  ];

  return (
    <div dir="rtl" className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold">صحة النظام</h1>
          <p className="text-sm text-muted-foreground">
            آخر تحديث: {dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleString("ar-EG") : "—"}
          </p>
        </div>
        <button
          onClick={() => { refetch(); qc.invalidateQueries({ queryKey: ["health-counts"] }); }}
          className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-lg font-semibold hover:opacity-90"
        >
          <RefreshCw className="w-4 h-4" /> تحديث
        </button>
      </div>

      {/* Overall banner */}
      <div className={`rounded-xl border-2 p-4 flex items-center gap-3 ${
        overall === "OK" ? "bg-emerald-50 border-emerald-200" :
        overall === "WARN" ? "bg-amber-50 border-amber-200" :
        "bg-red-50 border-red-200"
      }`}>
        <StatusIcon status={overall} />
        <div className="flex-1">
          <div className="font-bold">
            {overall === "OK" ? "النظام يعمل بشكل طبيعي" : overall === "WARN" ? "توجد تنبيهات تحتاج مراجعة" : overall === "UNKNOWN" ? "جارٍ التحقق من حالة النظام" : "توجد مشكلة تحتاج مراجعة"}
          </div>
          <div className="text-sm text-muted-foreground">فحص تلقائي كل 60 ثانية</div>
        </div>
      </div>

      {/* Key metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "المنتجات النشطة", value: counts?.products ?? "—" },
          { label: "إجمالي الطلبات", value: counts?.orders ?? "—" },
          { label: "العملاء المسجلين", value: counts?.customers ?? "—" },
          { label: "إشعارات غير مقروءة", value: counts?.unread ?? "—" },
        ].map((m) => (
          <div key={m.label} className="bg-card border rounded-xl p-4">
            <div className="text-xs text-muted-foreground mb-1">{m.label}</div>
            <div className="text-2xl font-extrabold">{m.value}</div>
          </div>
        ))}
      </div>

      {/* DB integrity checks */}
      <div className="bg-card border rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b flex items-center gap-2 font-bold">
          <Database className="w-4 h-4" /> سلامة قاعدة البيانات والعلاقات
        </div>
        <div className="divide-y">
          {isLoading && <div className="p-6 text-center text-muted-foreground">جارٍ الفحص...</div>}
          {dbHealth?.map((row) => (
            <div key={row.check_name} className="p-3 flex items-center gap-3">
              <StatusIcon status={row.status} />
              <div className="flex-1">
                <div className="font-semibold text-sm">{translateCheck(row.check_name)}</div>
                <div className="text-xs text-muted-foreground">{row.details}</div>
              </div>
              <StatusBadge status={row.status} />
            </div>
          ))}
        </div>
      </div>

      {/* Services */}
      <div className="bg-card border rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b flex items-center gap-2 font-bold">
          <Shield className="w-4 h-4" /> حالة خدمات النظام
        </div>
        <div className="divide-y">
          {services.map((s) => (
            <div key={s.name} className="p-3 flex items-center gap-3">
              <s.icon className="w-5 h-5 text-muted-foreground" />
              <div className="flex-1">
                <div className="font-semibold text-sm">{s.name}</div>
                <div className="text-xs text-muted-foreground">{s.detail}</div>
              </div>
              <StatusBadge status={s.status} />
            </div>
          ))}
        </div>
      </div>

      {/* Backup info */}
      <div className="bg-card border rounded-xl p-4">
        <div className="flex items-center gap-2 font-bold mb-2">
          <HardDrive className="w-4 h-4" /> النسخ الاحتياطي
        </div>
        <p className="text-sm text-muted-foreground">
          لا تعرض هذه الشاشة دليلًا على وجود نسخة احتياطية خادمية حديثة. لا يُعتمد النسخ الاحتياطي
          إلا بعد ظهور تاريخ آخر نسخة ناجحة واختبار استعادة موثّق من لوحة الاستضافة. يمكن إنشاء تصدير
          مستقل من <strong>إعدادات النظام → تصدير البيانات</strong>.
        </p>
      </div>
    </div>
  );
}

function translateCheck(name: string): string {
  const map: Record<string, string> = {
    orphan_profiles: "ملفات تعريفية بدون مستخدم",
    missing_profiles: "مستخدمون بدون ملف تعريفي",
    orphan_orders: "طلبات بدون مالك",
    products_without_prices: "منتجات نشطة بدون سعر",
    trigger_handle_new_user: "محفّز إنشاء ملف تعريفي تلقائي",
  };
  return map[name] || name;
}
