import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { History, Plus, RotateCcw, Trash2, ShieldCheck, Database, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { fingerprintRows, verifyRestore, type RestoreVerification } from "@/lib/perf/restore-verify";
import { measure } from "@/lib/perf/budgets";

/** الجداول المشمولة في نقطة الاستعادة — تُقارن بصمتها بعد الاستعادة. */
const RESTORE_TABLES = ["products", "product_prices", "categories", "pricing_rules", "offer_items", "admin_settings"] as const;

export const Route = createFileRoute("/admin/restore")({
  head: () => ({
    meta: [
      { title: "استعادة النظام | بوابة العامري" },
      { name: "description", content: "إنشاء نقاط استعادة للنظام قبل أي تحديث كبير والرجوع إليها عند الحاجة." },
      { property: "og:title", content: "استعادة النظام | بوابة العامري" },
      { property: "og:description", content: "نقاط استعادة آمنة لبيانات الأصناف والأسعار والتصنيفات والإعدادات." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RestorePage,
});

type Point = {
  id: string;
  label: string;
  note: string | null;
  kind: string;
  rows_count: number;
  created_at: string;
  restored_at: string | null;
};

const fmt = (d: string) =>
  new Date(d).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" });

function RestorePage() {
  const qc = useQueryClient();
  const [label, setLabel] = useState("");
  const [note, setNote] = useState("");
  const [verification, setVerification] = useState<RestoreVerification | null>(null);

  const { data: points, isLoading } = useQuery({
    queryKey: ["restore-points"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("system_restore_points")
        .select("id,label,note,kind,rows_count,created_at,restored_at")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as Point[];
    },
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["restore-points"] });

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("create_restore_point", {
        _label: label || "نقطة استعادة يدوية",
        _note: note || undefined,
        _kind: "manual",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم إنشاء نقطة الاستعادة");
      setLabel(""); setNote("");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const restore = useMutation({
    mutationFn: async (id: string) => {
      // البصمة المتوقعة تُقرأ من حمولة نقطة الاستعادة نفسها.
      const { data: point, error: pErr } = await supabase
        .from("system_restore_points").select("payload").eq("id", id).maybeSingle();
      if (pErr) throw pErr;
      const payload = (point?.payload ?? {}) as Record<string, Array<Record<string, unknown>>>;

      const { data, error } = await measure("api_write_p95", async () =>
        await supabase.rpc("restore_system_point", { _id: id }),
      );
      if (error) throw error;
      const rows = (data?.[0] as { restored_rows: number } | undefined)?.restored_rows ?? 0;

      // تحقق فعلي بعد الاستعادة: عدد السجلات + مجموع تحقّق لكل جدول.
      const expected = [] as ReturnType<typeof fingerprintRows>[];
      const actual = [] as ReturnType<typeof fingerprintRows>[];
      for (const table of RESTORE_TABLES) {
        const snapRows = payload[table];
        if (!Array.isArray(snapRows) || snapRows.length === 0) continue;
        const cols = Object.keys(snapRows[0]).sort();
        expected.push(fingerprintRows(table, snapRows, cols));
        const { data: live, error: lErr } = await supabase
          .from(table as any).select(cols.join(",")).limit(10000);
        if (lErr) throw lErr;
        actual.push(fingerprintRows(table, (live ?? []) as unknown as Array<Record<string, unknown>>, cols));
      }
      return { rows, report: verifyRestore(expected, actual) };
    },
    onSuccess: ({ rows, report }) => {
      setVerification(report);
      if (report.ok) toast.success(`تمت الاستعادة والتحقق — ${rows} سجلًا مطابقًا`);
      else toast.warning(`تمت الاستعادة مع ملاحظات سلامة (${report.problems.length})`);
      qc.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("delete_restore_point", { _id: id });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم حذف نقطة الاستعادة"); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });

  // إعدادات النسخ الاحتياطي الآلي
  const { data: backupCfg } = useQuery({
    queryKey: ["backup-config"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("admin_settings_private")
        .select("id,backup_frequency_hours,backup_max_points")
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as { id: number; backup_frequency_hours: number; backup_max_points: number } | null;
    },
  });

  const saveCfg = useMutation({
    mutationFn: async (patch: { backup_frequency_hours?: number; backup_max_points?: number }) => {
      if (!backupCfg?.id) throw new Error("تعذّر تحميل الإعدادات");
      const { error } = await supabase.from("admin_settings_private").update(patch).eq("id", backupCfg.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم حفظ إعدادات النسخ الاحتياطي");
      qc.invalidateQueries({ queryKey: ["backup-config"] });
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // تشغيل النسخة الآلية عند استحقاق موعدها
  useEffect(() => {
    let done = false;
    (async () => {
      const { data, error } = await supabase.rpc("auto_backup_tick" as any);
      if (done || error) return;
      if ((data as any)?.created) {
        toast.success("تم إنشاء نسخة احتياطية آلية حسب الجدول");
        invalidate();
      }
    })();
    return () => { done = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  return (
    <div className="space-y-4" dir="rtl">
      <header className="rounded-2xl bg-hero-gradient text-primary-foreground p-5 shadow-card">
        <h1 className="text-xl font-extrabold flex items-center gap-2">
          <History className="w-5 h-5" /> استعادة النظام
        </h1>
        <p className="text-sm opacity-90 mt-1">
          أنشئ نقطة استعادة قبل أي تحديث أو استيراد كبير، وارجع إليها بضغطة واحدة.
        </p>
      </header>

      {verification && (
        <section className={`rounded-2xl border p-4 shadow-card space-y-2 ${verification.ok ? "border-emerald-500/40 bg-emerald-500/5" : "border-amber-500/50 bg-amber-500/5"}`}>
          <h2 className="font-extrabold flex items-center gap-2 text-brand-900">
            {verification.ok
              ? <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              : <AlertTriangle className="w-4 h-4 text-amber-600" />}
            تقرير التحقق بعد الاستعادة
          </h2>
          <div className="grid gap-1.5 text-xs">
            {verification.tables.map((t) => (
              <div key={t.table} className="flex items-center justify-between rounded-lg bg-background/70 px-3 py-2">
                <span className="font-bold">{t.table}</span>
                <span className={t.match ? "text-emerald-600" : "text-amber-600"}>
                  {t.actualRows} / {t.expectedRows} سجل — {t.match ? "مطابق ✓" : "غير مطابق"}
                </span>
              </div>
            ))}
          </div>
          {verification.problems.map((p) => (
            <p key={p} className="text-xs text-amber-700">{p}</p>
          ))}
        </section>
      )}

      <section className="rounded-2xl border border-border/60 bg-card p-4 shadow-card space-y-3">
        <h2 className="font-extrabold text-brand-900 flex items-center gap-2">
          <Plus className="w-4 h-4 text-primary" /> إنشاء نقطة استعادة جديدة
        </h2>
        <div className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="اسم النقطة (مثال: قبل استيراد أسعار أغسطس)"
            className="h-11 rounded-xl border border-border bg-background px-3 text-sm"
          />
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="ملاحظة اختيارية"
            className="h-11 rounded-xl border border-border bg-background px-3 text-sm"
          />
          <button
            onClick={() => create.mutate()}
            disabled={create.isPending}
            className="h-11 px-5 rounded-xl bg-hero-gradient text-primary-foreground font-extrabold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {create.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            إنشاء النقطة
          </button>
        </div>
        <p className="text-xs text-muted-foreground flex items-center gap-1">
          <Database className="w-3.5 h-3.5" />
          تشمل النقطة: الأصناف، أسعار الفئات، التصنيفات، قواعد التسعير، العروض، وإعدادات النظام.
        </p>
      </section>

      <section className="rounded-2xl border border-border/60 bg-card p-4 shadow-card space-y-3">
        <h2 className="font-extrabold text-brand-900 flex items-center gap-2">
          <Database className="w-4 h-4 text-primary" /> جدولة النسخ الاحتياطي التلقائي
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-sm space-y-1">
            <span className="font-bold text-brand-900">تكرار النسخ الاحتياطي</span>
            <select
              value={String(backupCfg?.backup_frequency_hours ?? 24)}
              onChange={(e) => saveCfg.mutate({ backup_frequency_hours: Number(e.target.value) })}
              disabled={!backupCfg || saveCfg.isPending}
              className="w-full h-11 rounded-xl border border-border bg-background px-3 text-sm"
            >
              <option value="6">كل 6 ساعات</option>
              <option value="8">كل 8 ساعات</option>
              <option value="24">يوميًا (كل 24 ساعة)</option>
            </select>
          </label>
          <label className="text-sm space-y-1">
            <span className="font-bold text-brand-900">الحد الأقصى لعدد النسخ المحفوظة</span>
            <select
              value={String(backupCfg?.backup_max_points ?? 10)}
              onChange={(e) => saveCfg.mutate({ backup_max_points: Number(e.target.value) })}
              disabled={!backupCfg || saveCfg.isPending}
              className="w-full h-11 rounded-xl border border-border bg-background px-3 text-sm"
            >
              {[5, 10, 15, 20, 30].map((n) => (
                <option key={n} value={n}>{n} نقطة</option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          عند تجاوز الحد الأقصى يُحذف الأقدم تلقائيًا (نظام FIFO)، وتُنشأ النسخة الآلية عند استحقاق موعدها.
        </p>
      </section>



      <section className="rounded-2xl border border-border/60 bg-card overflow-hidden shadow-card">
        <div className="bg-hero-gradient text-primary-foreground px-4 py-3 font-extrabold text-sm">
          نقاط الاستعادة المحفوظة
        </div>
        {isLoading ? (
          <div className="p-6 text-center text-muted-foreground text-sm">جارٍ التحميل…</div>
        ) : !points?.length ? (
          <div className="p-6 text-center text-muted-foreground text-sm">لا توجد نقاط استعادة بعد.</div>
        ) : (
          <ul className="divide-y divide-border/60">
            {points.map((p) => (
              <li key={p.id} className="p-4 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm flex items-center gap-2">
                    {p.label}
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${p.kind === "auto" ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}`}>
                      {p.kind === "auto" ? "تلقائية" : "يدوية"}
                    </span>
                    {p.restored_at && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800">
                        استُعيدت {fmt(p.restored_at)}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {fmt(p.created_at)} · {p.rows_count} سجل {p.note ? `· ${p.note}` : ""}
                  </div>
                </div>
                <button
                  onClick={() => {
                    if (confirm(`استعادة النظام إلى «${p.label}»؟ سيتم إنشاء نقطة أمان تلقائية قبل التنفيذ.`)) restore.mutate(p.id);
                  }}
                  disabled={restore.isPending}
                  className="h-9 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-bold flex items-center gap-1.5 disabled:opacity-60"
                >
                  {restore.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                  استعادة
                </button>
                <button
                  onClick={() => { if (confirm("حذف نقطة الاستعادة نهائيًا؟")) remove.mutate(p.id); }}
                  className="h-9 px-3 rounded-lg bg-destructive/10 text-destructive text-xs font-bold flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" /> حذف
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
