import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRealtime } from "@/lib/realtime/channel";
import { formatMoney } from "@/lib/tiers";
import { useEffect, useMemo, useRef, useState } from "react";
import { OrderProgress, STATUS_LABEL, STATUS_BADGE, normalizeStatus } from "@/components/OrderProgress";
import { ChevronLeft, ClipboardList, BellRing, MailOpen, LayoutGrid, ChevronDown, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { playNewOrderChime, soundEnabled, setSoundEnabled } from "@/lib/ux/alert-sound";


const TABS = [
  { key: "all", label: "الكل" },
  { key: "pending", label: "تم استلام الطلب" },
  { key: "reviewing", label: "جاري المراجعة" },
  { key: "confirmed", label: "تم التأكيد" },
  { key: "cancelled", label: "ملغى" },
] as const;

const STATUS_PRIORITY: Record<string, number> = {
  pending: 0, reviewing: 1, confirmed: 2, preparing: 2, out_for_delivery: 2, delivered: 2, cancelled: 3,
};


export const Route = createFileRoute("/admin/orders")({
  component: AdminOrders,
});

function AdminOrders() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<string>("all");
  const [view, setView] = useState<"list" | "board">("board");
  const [sound, setSound] = useState(true);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [flash, setFlash] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { setSound(soundEnabled()); }, []);

  const toggleSection = (key: string) => setCollapsed((c) => ({ ...c, [key]: !c[key] }));

  const { data: orders } = useQuery({
    queryKey: ["admin-orders"],
    queryFn: async () => (await supabase
      .from("orders")
      .select("id,order_number,order_code,status,total,tier,notes,created_at,received_at,admin_read_at,order_status_history(status),profiles!orders_user_id_profiles_fkey(full_name,shop_name,phone),order_items(product_name,quantity)")
      .order("created_at", { ascending: false })).data ?? [],
  });

  // Realtime: any change in orders reflects instantly
  // بند 8: اشتراك موحّد عبر مدير القنوات (منع التكرار + تنظيف مضمون).
  // بند 10: تنبيه صوتي ومرئي فوري عند وصول طلب جديد.
  useRealtime("admin-orders-live", [{ table: "orders" }], (payload?: any) => {
    qc.invalidateQueries({ queryKey: ["admin-orders"] });
    qc.invalidateQueries({ queryKey: ["admin-new-orders"] });
    if (payload?.eventType === "INSERT") {
      playNewOrderChime();
      toast.success("وصل طلب جديد الآن", { description: "تم تحديث قائمة الطلبات لحظيًا" });
      setFlash(true);
      if (flashTimer.current) clearTimeout(flashTimer.current);
      flashTimer.current = setTimeout(() => setFlash(false), 4000);
    }
  }, [qc]);

  useEffect(() => () => { if (flashTimer.current) clearTimeout(flashTimer.current); }, []);


  // الانتقال المباشر إلى «طلبات اليوم» عند القدوم من تنبيه لوحة التحكم
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash === "#today-orders") {
      setTimeout(() => document.getElementById("today-orders")?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
    }
  }, []);

  // الجزء السفلي: التنبيهات الواردة من خارج التطبيق فقط (أجهزة جديدة، طلبات
  // تغيير كلمة المرور، رسائل إدارية...). طلبات العملاء مستثناة نهائيًا حتى لا
  // تتكرر مع الجزء العلوي.
  const { data: externalAlerts } = useQuery({
    queryKey: ["admin-external-alerts"],
    refetchInterval: 60000,
    queryFn: async () => (await supabase
      .from("notifications")
      .select("id,title,body,created_at,read_at,order_id,audience")
      .eq("audience", "admin")
      .is("order_id", null)
      .order("created_at", { ascending: false })
      .limit(30)).data ?? [],
  });

  const unreadCount = useMemo(
    () => (orders ?? []).filter((o: any) => !o.admin_read_at).length,
    [orders],
  );

  const markAllRead = async () => {
    const ids = (orders ?? []).filter((o: any) => !o.admin_read_at).map((o: any) => o.id);
    if (!ids.length) return;
    const { data: userRes } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("orders")
      .update({ admin_read_at: new Date().toISOString(), admin_read_by: userRes?.user?.id ?? null } as any)
      .in("id", ids);
    if (error) return toast.error(error.message);
    toast.success("تم تعليم جميع الطلبات كمقروءة");
    qc.invalidateQueries({ queryKey: ["admin-orders"] });
    qc.invalidateQueries({ queryKey: ["admin-new-orders"] });
  };

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: 0 };
    for (const o of orders ?? []) {
      c.all++;
      const s = normalizeStatus((o as any).status);
      c[s] = (c[s] || 0) + 1;
    }
    return c;
  }, [orders]);

  const filtered = useMemo(() => {
    const list = tab === "all" ? (orders ?? []) : (orders ?? []).filter((o: any) => normalizeStatus(o.status) === tab);

    return [...list].sort((a: any, b: any) => {
      const pa = STATUS_PRIORITY[a.status] ?? 99;
      const pb = STATUS_PRIORITY[b.status] ?? 99;
      if (pa !== pb) return pa - pb;
      return +new Date(b.created_at) - +new Date(a.created_at);
    });
  }, [orders, tab]);

  // تجميع يومي: «طلبات اليوم» تنتقل تلقائيًا إلى «الطلبات السابقة» بعد 24 ساعة.
  const { today, previous } = useMemo(() => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const today: any[] = [];
    const previous: any[] = [];
    for (const o of filtered) (+new Date(o.created_at) >= cutoff ? today : previous).push(o);
    return { today, previous };
  }, [filtered]);

  const renderCard = (o: any) => {
    const itemCount = (o.order_items ?? []).reduce((s: number, it: any) => s + Number(it.quantity || 0), 0);
    const isNew = normalizeStatus(o.status) === "pending" && +new Date(o.created_at) >= Date.now() - 24 * 60 * 60 * 1000;
    const unread = !o.admin_read_at;
    return (
      <Link
        key={o.id}
        to="/admin/order/$id"
        params={{ id: o.id }}
        className={`block bg-card border rounded-2xl overflow-hidden hover:shadow-card transition group ${
          unread ? "border-primary/60 ring-1 ring-primary/30 bg-primary/[0.03]" : ""
        }`}
      >
        <div className="p-4 flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <div className="font-extrabold text-primary truncate flex items-center gap-2">
              {unread && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary text-primary-foreground shrink-0">غير مقروء</span>
              )}
              {isNew && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white shrink-0">جديد</span>
              )}
              <span className="truncate">{o.order_code || `طلب #${o.order_number}`} — {o.profiles?.full_name || "-"}</span>
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">
              {o.profiles?.shop_name || "-"} · <span dir="ltr">{o.profiles?.phone || "-"}</span>
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">
              وصل: {new Date(o.received_at ?? o.created_at).toLocaleString("ar")}
              {o.admin_read_at ? ` · قُرئ: ${new Date(o.admin_read_at).toLocaleString("ar")}` : ""}
            </div>
            <div className="text-xs mt-1 text-muted-foreground">
              {(o.order_items ?? []).length} صنف · {itemCount} قطعة
            </div>
          </div>
          <div className="text-left shrink-0">
            <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${STATUS_BADGE[o.status] || ""}`}>
              {STATUS_LABEL[o.status] || o.status}
            </span>
            <div className="font-extrabold text-primary mt-1.5">{formatMoney(o.total)}</div>
          </div>
        </div>
        <div className="px-3 pb-3 pt-1">
          <OrderProgress status={o.status} history={(o as any).order_status_history} size="sm" />
        </div>
        <div className="border-t bg-muted/30 px-4 py-2 flex items-center justify-end">
          <span className="text-xs font-semibold text-primary flex items-center gap-1 group-hover:translate-x-[-2px] transition">
            فتح تفاصيل الطلب <ChevronLeft className="w-3.5 h-3.5" />
          </span>
        </div>
      </Link>
    );
  };

  // ---- لوحة المراحل (Kanban) — سبع مراحل معتمدة -------------------------------
  // «جديد» مرحلة مشتقة: طلب لم تفتحه الإدارة بعد (admin_read_at فارغ).
  const BOARD_COLUMNS = [
    { key: "new", label: "جديد", db: "pending", clr: "border-t-primary" },
    { key: "pending", label: "تم استلام الطلب", clr: "border-t-amber-400", db: "pending" },
    { key: "reviewing", label: "جاري المراجعة", clr: "border-t-sky-400", db: "reviewing" },
    { key: "confirmed", label: "تم التأكيد", clr: "border-t-emerald-500", db: "confirmed" },
    { key: "preparing", label: "جاهز للتسليم", clr: "border-t-teal-500", db: "preparing" },
    { key: "delivered", label: "مكتمل", clr: "border-t-indigo-500", db: "delivered" },
    { key: "cancelled", label: "ملغي", clr: "border-t-slate-400", db: "cancelled" },
  ] as const;

  /** عمود اللوحة الذي ينتمي إليه الطلب. */
  const boardKeyOf = (o: any): string => {
    const s = String(o.status);
    if (s === "cancelled") return "cancelled";
    if (s === "delivered") return "delivered";
    if (s === "preparing" || s === "out_for_delivery") return "preparing";
    if (s === "confirmed") return "confirmed";
    if (s === "reviewing") return "reviewing";
    return o.admin_read_at ? "pending" : "new";
  };

  const moveStatus = async (orderId: string, colKey: string) => {
    const col = BOARD_COLUMNS.find((c) => c.key === colKey);
    if (!col) return;
    const patch: Record<string, unknown> = { status: col.db };
    // السحب إلى «جديد» يعيد الطلب غير مقروء؛ وأي عمود آخر يعتبره مقروءًا.
    if (colKey === "new") patch.admin_read_at = null;
    else if (colKey === "pending") patch.admin_read_at = new Date().toISOString();
    const { error } = await supabase.from("orders").update(patch as any).eq("id", orderId);
    if (error) return toast.error(error.message);
    toast.success("تم تحديث مرحلة الطلب");
    qc.invalidateQueries({ queryKey: ["admin-orders"] });
    qc.invalidateQueries({ queryKey: ["admin-new-orders"] });
  };

  const renderBoardCard = (o: any) => (
    <div
      key={o.id}
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", o.id)}
      className={`bg-card border rounded-xl p-3 text-xs space-y-1 cursor-grab active:cursor-grabbing ${
        o.admin_read_at ? "" : "border-primary/60 ring-1 ring-primary/20"
      }`}
    >
      <Link to="/admin/order/$id" params={{ id: o.id }} className="font-bold text-primary block truncate">
        {o.order_code || `طلب #${o.order_number}`}
      </Link>
      <div className="text-muted-foreground truncate">{o.profiles?.full_name || "-"}</div>
      <div className="flex items-center justify-between">
        <span className="font-extrabold text-primary">{formatMoney(o.total)}</span>
        <span className="text-[10px] text-muted-foreground">
          {new Date(o.received_at ?? o.created_at).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" })}
        </span>
      </div>
    </div>
  );

  /** تجميع الطلبات حسب اليوم داخل كل مرحلة — مع أقسام قابلة للطي. */
  const groupByDay = (list: any[]) => {
    const map = new Map<string, any[]>();
    for (const o of list) {
      const d = new Date(o.received_at ?? o.created_at);
      const key = d.toISOString().slice(0, 10);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(o);
    }
    const todayKey = new Date().toISOString().slice(0, 10);
    return Array.from(map.entries())
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([key, items]) => ({
        key,
        label: key === todayKey ? "اليوم" : new Date(key).toLocaleDateString("ar", { weekday: "long", day: "numeric", month: "short" }),
        items,
      }));
  };

  const renderBoard = () => (
    <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
      {BOARD_COLUMNS.map((col) => {
        const list = (orders ?? []).filter((o: any) => boardKeyOf(o) === col.key);
        const days = groupByDay(list);
        return (
          <div
            key={col.key}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData("text/plain");
              if (id) moveStatus(id, col.key);
            }}
            className={`rounded-2xl border border-t-4 ${col.clr} bg-muted/20 p-2 space-y-2 min-h-[160px]`}
          >
            <div className="header-gradient flex items-center justify-between px-2 py-1.5 text-xs">
              <span>{col.label}</span>
              <span className="rounded-full px-2 py-0.5 bg-card border">{list.length}</span>
            </div>
            {list.length === 0
              ? <div className="text-[11px] text-muted-foreground text-center py-6">اسحب طلبًا إلى هنا</div>
              : days.map((d) => {
                  const sectionKey = `${col.key}:${d.key}`;
                  const isCollapsed = !!collapsed[sectionKey];
                  return (
                    <div key={sectionKey} className="space-y-2">
                      <button
                        type="button"
                        onClick={() => toggleSection(sectionKey)}
                        className="w-full flex items-center justify-between px-1 py-1 text-[11px] font-bold text-muted-foreground hover:text-foreground transition"
                      >
                        <span className="flex items-center gap-1">
                          <ChevronDown className={`w-3.5 h-3.5 transition ${isCollapsed ? "-rotate-90" : ""}`} />
                          {d.label}
                        </span>
                        <span className="rounded-full px-1.5 bg-card border">{d.items.length}</span>
                      </button>
                      {!isCollapsed && d.items.map(renderBoardCard)}
                    </div>
                  );
                })}
          </div>
        );

      })}
    </div>
  );

  return (
    <div className="space-y-3">

      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <ClipboardList className="w-5 h-5 text-primary" /> الطلبات
          {unreadCount > 0 && (
            <span className="text-[11px] font-bold px-2 py-1 rounded-full bg-primary text-primary-foreground flex items-center gap-1">
              <BellRing className="w-3.5 h-3.5" /> {unreadCount} غير مقروء
            </span>
          )}
        </h2>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border overflow-hidden text-xs font-bold">
            <button
              onClick={() => setView("list")}
              className={`h-9 px-3 flex items-center gap-1 ${view === "list" ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
            >
              <ClipboardList className="w-4 h-4" /> قائمة
            </button>
            <button
              onClick={() => setView("board")}
              className={`h-9 px-3 flex items-center gap-1 ${view === "board" ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
            >
              <LayoutGrid className="w-4 h-4" /> لوحة المراحل
            </button>
          </div>
          <button
            onClick={() => { const v = !sound; setSound(v); setSoundEnabled(v); }}
            title={sound ? "إيقاف التنبيه الصوتي" : "تشغيل التنبيه الصوتي"}
            className="h-9 px-3 rounded-lg border text-xs font-bold hover:bg-muted flex items-center gap-1"
          >
            {sound ? <Volume2 className="w-4 h-4 text-primary" /> : <VolumeX className="w-4 h-4 text-muted-foreground" />}
            {sound ? "التنبيه مفعّل" : "التنبيه متوقف"}
          </button>
          {unreadCount > 0 && (
            <button onClick={markAllRead} className="h-9 px-3 rounded-lg border text-xs font-bold hover:bg-muted flex items-center gap-1">
              <MailOpen className="w-4 h-4" /> تعليم الكل كمقروء
            </button>
          )}
        </div>
      </div>

      {flash && (
        <div className="rounded-2xl border border-primary/50 bg-primary/10 px-4 py-3 text-sm font-bold text-primary flex items-center gap-2 animate-pulse">
          <BellRing className="w-4 h-4" /> وصل طلب جديد الآن
        </div>
      )}


      {view === "board" ? renderBoard() : (
      <>


      <div className="flex flex-wrap gap-2 sticky top-16 bg-background/80 backdrop-blur py-2 z-10">
        {TABS.map((t) => {
          const active = tab === t.key;
          const c = counts[t.key] || 0;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`h-9 px-3 rounded-full text-xs font-bold border transition flex items-center gap-1.5 ${
                active ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted"
              }`}
            >
              {t.label}
              <span className={`text-[10px] rounded-full px-1.5 py-0.5 ${active ? "bg-white/20" : "bg-muted"}`}>{c}</span>
            </button>
          );
        })}
      </div>

      {(
        <div className="space-y-6">
          <section className="space-y-3" id="today-orders">
            <button
              type="button"
              onClick={() => toggleSection("list:today")}
              className="flex items-center gap-2 text-sm font-bold scroll-mt-24"
            >
              <ChevronDown className={`w-4 h-4 transition ${collapsed["list:today"] ? "-rotate-90" : ""}`} />
              <span className="text-primary">طلبات اليوم</span>
              <span className="text-[10px] rounded-full px-2 py-0.5 bg-primary/10 text-primary">{today.length}</span>
            </button>
            {!collapsed["list:today"] && (today.length === 0
              ? <div className="text-center py-8 text-muted-foreground text-sm border rounded-2xl bg-card">لا توجد طلبات اليوم</div>
              : today.map(renderCard))}
          </section>

          {/* الجزء السفلي — تنبيهات وإشعارات خارجية فقط (بدون أي طلب عميل) */}
          <section className="space-y-3">
            <button
              type="button"
              onClick={() => toggleSection("list:alerts")}
              className="flex items-center gap-2 text-sm font-bold"
            >
              <ChevronDown className={`w-4 h-4 transition ${collapsed["list:alerts"] ? "-rotate-90" : ""}`} />
              <span className="text-primary">التنبيهات والإشعارات الواردة</span>
              <span className="text-[10px] rounded-full px-2 py-0.5 bg-primary/10 text-primary">{(externalAlerts ?? []).length}</span>
            </button>
            {!collapsed["list:alerts"] && ((externalAlerts ?? []).length === 0
              ? <div className="text-center py-8 text-muted-foreground text-sm border rounded-2xl bg-card">لا توجد تنبيهات خارجية</div>
              : (
                <div className="bg-card border rounded-2xl divide-y overflow-hidden">
                  {(externalAlerts ?? []).map((n: any) => (
                    <Link key={n.id} to="/admin/notifications" className="block p-3 hover:bg-muted/50 transition">
                      <div className="font-semibold text-[13px] flex items-center gap-2">
                        {!n.read_at && <span className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                        {n.title}
                      </div>
                      {n.body && <div className="text-xs text-muted-foreground mt-0.5">{n.body}</div>}
                      <div className="text-[11px] text-muted-foreground mt-1">{new Date(n.created_at).toLocaleString("ar")}</div>
                    </Link>
                  ))}
                </div>
              ))}
          </section>

          {previous.length > 0 && (
            <section className="space-y-3">
              <button
                type="button"
                onClick={() => toggleSection("list:previous")}
                className="flex items-center gap-2 text-sm font-bold"
              >
                <ChevronDown className={`w-4 h-4 transition ${collapsed["list:previous"] ? "-rotate-90" : ""}`} />
                <span className="text-muted-foreground">الطلبات السابقة</span>
                <span className="text-[10px] rounded-full px-2 py-0.5 bg-muted">{previous.length}</span>
              </button>
              {!collapsed["list:previous"] && previous.map(renderCard)}
            </section>
          )}
        </div>

      )}
      </>
      )}
    </div>

  );
}

