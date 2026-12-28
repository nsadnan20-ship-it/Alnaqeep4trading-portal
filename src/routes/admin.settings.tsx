import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { FeaturedItemsManager } from "@/components/admin/FeaturedItemsManager";

import {
  getSoundEnabled, setSoundEnabled,
  getDesktopEnabled, setDesktopEnabled,
  requestNotificationPermission, playBeep, showDesktopNotification,
} from "@/lib/admin-alerts";

export const Route = createFileRoute("/admin/settings")({
  component: AdminSettings,
});

function AdminSettings() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ["admin-settings"],
    queryFn: async () => (await supabase.from("admin_settings").select("*").eq("id", 1).maybeSingle()).data,
  });
  const [wa, setWa] = useState("");
  const [storeName, setStoreName] = useState("");
  const [offer, setOffer] = useState("");
  const [visMin, setVisMin] = useState(false);
  const [visMinVal, setVisMinVal] = useState(0);
  const [visWhitelist, setVisWhitelist] = useState(false);
  const [lowMode, setLowMode] = useState<"percent" | "fixed">("percent");
  const [lowPercent, setLowPercent] = useState(10);
  const [lowFixed, setLowFixed] = useState(5);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data) {
      setWa(data.whatsapp_number ?? "");
      setStoreName(data.store_name ?? "");
      setOffer((data as any).daily_offer ?? "");
      setVisMin(!!(data as any).visibility_use_min_stock);
      setVisMinVal(Number((data as any).visibility_min_stock ?? 0));
      setVisWhitelist(!!(data as any).visibility_use_whitelist);
      setLowMode(((data as any).low_stock_mode === "fixed" ? "fixed" : "percent"));
      setLowPercent(Number((data as any).low_stock_percent ?? 10));
      setLowFixed(Number((data as any).low_stock_fixed ?? 5));
    }
  }, [data]);

  const save = async () => {
    setBusy(true);
    const { error } = await supabase.from("admin_settings").update({
      whatsapp_number: wa.replace(/\D/g, ""),
      store_name: storeName,
      daily_offer: offer || null,
      visibility_use_min_stock: visMin,
      visibility_min_stock: Math.max(0, Number(visMinVal) || 0),
      visibility_use_whitelist: visWhitelist,
      low_stock_mode: lowMode,
      low_stock_percent: Math.max(0, Math.min(100, Number(lowPercent) || 0)),
      low_stock_fixed: Math.max(0, Number(lowFixed) || 0),
    } as any).eq("id", 1);
    setBusy(false);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["admin-settings"] });
    qc.invalidateQueries({ queryKey: ["public-settings"] });
    qc.invalidateQueries({ queryKey: ["visibility-settings"] });
    qc.invalidateQueries({ queryKey: ["low-stock-settings"] });
    toast.success("تم الحفظ");
  };

  // Utility: grant self admin via SQL — but we can't from client. So show info.

  return (
    <div className="space-y-4 max-w-lg">
      <h2 className="text-xl font-bold">الإعدادات</h2>

      <div className="bg-card border rounded-2xl p-4 space-y-3">
        <div>
          <label className="text-sm font-medium">اسم المتجر</label>
          <input value={storeName} onChange={(e) => setStoreName(e.target.value)} className="mt-1 w-full h-11 rounded-lg border bg-background px-3" />
        </div>
        <div>
          <label className="text-sm font-medium">رقم واتساب الإدارة</label>
          <input value={wa} onChange={(e) => setWa(e.target.value)} placeholder="+967705181623" dir="ltr" className="mt-1 w-full h-11 rounded-lg border bg-background px-3" />
          <p className="text-xs text-muted-foreground mt-1">أدخل الرقم بصيغة دولية بدون + أو مسافات (مثال: +967705523076</p>
        </div>
        <div>
          <label className="text-sm font-medium">عرض اليوم (يظهر في رأس التطبيق للزبائن)</label>
          <textarea value={offer} onChange={(e) => setOffer(e.target.value)} placeholder="مثال: خصم 10% على الزيوت حتى نهاية اليوم" className="mt-1 w-full min-h-16 rounded-lg border bg-background p-2" />
          <p className="text-xs text-muted-foreground mt-1">اترك الحقل فارغاً لإخفاء الشريط.</p>
        </div>
        <button disabled={busy} onClick={save} className="h-11 px-6 rounded-lg bg-primary text-primary-foreground font-semibold disabled:opacity-60">{busy ? "..." : "حفظ"}</button>
      </div>

      <FeaturedItemsManager />



      <div className="bg-card border rounded-2xl p-4 space-y-3">
        <h3 className="font-bold">عرض الأصناف للعملاء</h3>
        <p className="text-xs text-muted-foreground">
          هذه الإعدادات تؤثر على واجهة العملاء فقط (الرئيسية، التصنيفات، المجموعات الفرعية، البحث، والعروض). جميع الأصناف تبقى ظاهرة في لوحة الإدارة.
        </p>

        <label className="flex items-start justify-between gap-3 border rounded-lg px-3 py-2">
          <div className="flex-1">
            <div className="text-sm font-semibold">إخفاء الأصناف ذات الرصيد المنخفض</div>
            <div className="text-[11px] text-muted-foreground">لن يُعرض للعميل أي صنف يقل رصيده عن الحد المحدد.</div>
          </div>
          <input type="checkbox" checked={visMin} onChange={(e) => setVisMin(e.target.checked)} className="w-5 h-5 mt-1" />
        </label>

        <div className={`flex items-center gap-2 border rounded-lg px-3 py-2 ${visMin ? "" : "opacity-50"}`}>
          <label className="text-sm font-medium">الحد الأدنى للرصيد</label>
          <input
            type="number" min={0} value={visMinVal}
            disabled={!visMin}
            onChange={(e) => setVisMinVal(Math.max(0, Number(e.target.value) || 0))}
            className="w-24 h-9 rounded-lg border bg-background px-2 text-center"
          />
          <span className="text-xs text-muted-foreground">يجب أن يكون رصيد الصنف ≥ هذه القيمة ليظهر</span>
        </div>

        <label className="flex items-start justify-between gap-3 border rounded-lg px-3 py-2">
          <div className="flex-1">
            <div className="text-sm font-semibold">عرض الأصناف المحدّدة فقط (قائمة بيضاء)</div>
            <div className="text-[11px] text-muted-foreground">لن يُعرض للعميل إلا الأصناف التي تفعّل عليها «عرض للعميل» من إدارة المنتجات.</div>
          </div>
          <input type="checkbox" checked={visWhitelist} onChange={(e) => setVisWhitelist(e.target.checked)} className="w-5 h-5 mt-1" />
        </label>

        <p className="text-[11px] text-muted-foreground">
          عند تفعيل كلا الشرطين، يجب أن يستوفي الصنف الشرطين معاً ليظهر للعملاء.
        </p>

        <button disabled={busy} onClick={save} className="h-10 px-5 rounded-lg bg-primary text-primary-foreground font-semibold disabled:opacity-60">{busy ? "..." : "حفظ إعدادات العرض"}</button>
      </div>

      <div className="bg-card border rounded-2xl p-4 space-y-3">
        <h3 className="font-bold">حد التنبيه للمخزون المنخفض</h3>
        <p className="text-xs text-muted-foreground">
          يحدد متى تظهر حالة «مشارف على النفاد» للعميل ومتى يُنبَّه المخزن. يمكن اعتماد نسبة من الكمية المرجعية للصنف أو كمية ثابتة لجميع الأصناف.
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setLowMode("percent")}
            className={`h-10 rounded-lg border font-semibold text-sm ${lowMode === "percent" ? "bg-primary text-primary-foreground border-primary" : ""}`}
          >
            نسبة مئوية %
          </button>
          <button
            onClick={() => setLowMode("fixed")}
            className={`h-10 rounded-lg border font-semibold text-sm ${lowMode === "fixed" ? "bg-primary text-primary-foreground border-primary" : ""}`}
          >
            كمية ثابتة
          </button>
        </div>

        {lowMode === "percent" ? (
          <div className="flex items-center gap-2 border rounded-lg px-3 py-2">
            <label className="text-sm font-medium">النسبة</label>
            <input
              type="number" min={1} max={100} value={lowPercent}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setLowPercent(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
              className="w-24 h-9 rounded-lg border bg-background px-2 text-center"
            />
            <span className="text-xs text-muted-foreground">% من الكمية المرجعية لكل صنف</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 border rounded-lg px-3 py-2">
            <label className="text-sm font-medium">الكمية</label>
            <input
              type="number" min={0} value={lowFixed}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setLowFixed(Math.max(0, Number(e.target.value) || 0))}
              className="w-24 h-9 rounded-lg border bg-background px-2 text-center"
            />
            <span className="text-xs text-muted-foreground">وحدة أو أقل ⇒ مشارف على النفاد</span>
          </div>
        )}

        <button disabled={busy} onClick={save} className="h-10 px-5 rounded-lg bg-primary text-primary-foreground font-semibold disabled:opacity-60">{busy ? "..." : "حفظ حد المخزون"}</button>
      </div>



      <AdminAlertsPanel />


      <div className="bg-muted/40 border rounded-2xl p-4 text-sm text-muted-foreground">
        <div className="font-semibold text-foreground mb-2">معرّف حسابك:</div>
        <code className="bg-background px-2 py-1 rounded" dir="ltr">{user?.id}</code>
      </div>
    </div>
  );
}


function AdminAlertsPanel() {
  const [sound, setSound] = useState<boolean>(() => getSoundEnabled());
  const [desktop, setDesktop] = useState<boolean>(() => getDesktopEnabled());
  const [perm, setPerm] = useState<NotificationPermission>(
    typeof Notification !== "undefined" ? Notification.permission : "denied",
  );

  const toggleSound = (v: boolean) => { setSound(v); setSoundEnabled(v); };
  const toggleDesktop = async (v: boolean) => {
    setDesktop(v); setDesktopEnabled(v);
    if (v) {
      const p = await requestNotificationPermission();
      setPerm(p);
      if (p !== "granted") toast.error("لم يتم منح إذن الإشعارات في المتصفح");
    }
  };
  const test = () => {
    playBeep();
    showDesktopNotification("تنبيه تجريبي", "هذا اختبار للتنبيه الصوتي وإشعار سطح المكتب");
    toast.success("تم إرسال تنبيه تجريبي");
  };

  return (
    <div className="bg-card border rounded-2xl p-4 space-y-3">
      <h3 className="font-bold">تنبيهات الطلبات الجديدة</h3>
      <p className="text-xs text-muted-foreground">
        يظهر إشعار منبثق بجوار ساعة الجهاز عند وصول طلب جديد حتى أثناء استخدام برامج أخرى، مع تنبيه صوتي خفيف.
      </p>
      <label className="flex items-center justify-between gap-2 border rounded-lg px-3 py-2">
        <div>
          <div className="text-sm font-semibold">التنبيه الصوتي</div>
          <div className="text-[11px] text-muted-foreground">تشغيل صوت خفيف عند وصول طلب جديد.</div>
        </div>
        <input type="checkbox" checked={sound} onChange={(e) => toggleSound(e.target.checked)} className="w-5 h-5" />
      </label>
      <label className="flex items-center justify-between gap-2 border rounded-lg px-3 py-2">
        <div>
          <div className="text-sm font-semibold">إشعارات سطح المكتب</div>
          <div className="text-[11px] text-muted-foreground">
            {perm === "granted" ? "مفعّلة" : perm === "denied" ? "مرفوضة من المتصفح — فعّلها من إعدادات الموقع" : "بحاجة إلى منح إذن المتصفح"}
          </div>
        </div>
        <input type="checkbox" checked={desktop} onChange={(e) => toggleDesktop(e.target.checked)} className="w-5 h-5" />
      </label>
      <button onClick={test} className="h-9 px-4 rounded-lg border font-semibold text-sm">تنبيه تجريبي</button>
    </div>
  );
}
