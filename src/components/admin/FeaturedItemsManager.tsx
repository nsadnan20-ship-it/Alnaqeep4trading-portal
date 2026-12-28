/**
 * إدارة الأصناف المميزة (لوحة التحكم فقط).
 * - تفعيل/إيقاف قسم «العروض» في واجهة العميل.
 * - تفعيل/إيقاف الاختيار اليومي التلقائي للمجموعة.
 * - بحث وتحديد الأصناف التي تظهر في قسم العروض (`products.is_featured`).
 */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useSystemConfig } from "@/lib/config/system-config";
import { Flame, Search, Star } from "lucide-react";
import { toast } from "sonner";

interface Row { id: string; name: string; sku: string | null; is_featured: boolean }

export function FeaturedItemsManager() {
  const qc = useQueryClient();
  const { config, save } = useSystemConfig();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const { data: rows } = useQuery({
    queryKey: ["admin-featured-products"],
    staleTime: 30_000,
    queryFn: async () =>
      ((await supabase
        .from("products")
        .select("id,name,sku,is_featured")
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("is_featured", { ascending: false })
        .order("name")
        .limit(1000)).data ?? []) as Row[],
  });

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = rows ?? [];
    if (!term) return list.filter((r) => r.is_featured).concat(list.filter((r) => !r.is_featured).slice(0, 40));
    return list.filter((r) => r.name.toLowerCase().includes(term) || (r.sku ?? "").toLowerCase().includes(term)).slice(0, 60);
  }, [rows, q]);

  const featuredCount = (rows ?? []).filter((r) => r.is_featured).length;

  const toggle = async (row: Row) => {
    setBusy(row.id);
    const { error } = await supabase.from("products").update({ is_featured: !row.is_featured }).eq("id", row.id);
    setBusy(null);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["admin-featured-products"] });
    qc.invalidateQueries({ queryKey: ["featured-products"] });
    toast.success(row.is_featured ? "أُزيل من العروض" : "أُضيف للعروض");
  };

  const setUx = async (patch: Record<string, boolean>) => {
    await save({ ux: patch } as any);
    toast.success("تم الحفظ");
  };

  return (
    <div className="bg-card border rounded-2xl p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Flame className="w-4 h-4 text-primary" />
        <h3 className="font-bold">الأصناف المميزة وقسم العروض</h3>
      </div>
      <p className="text-xs text-muted-foreground">
        الأصناف المحددة هنا تظهر للعميل في تبويب «العروض» فقط. الأسعار لا تُعرض للعميل في جميع الأحوال.
      </p>

      <label className="flex items-start justify-between gap-3 border rounded-lg px-3 py-2">
        <div className="flex-1">
          <div className="text-sm font-semibold">تفعيل قسم «العروض» في واجهة العميل</div>
          <div className="text-[11px] text-muted-foreground">عند الإيقاف يعود تبويب «البحث» مكانه في الشريط السفلي.</div>
        </div>
        <input
          type="checkbox"
          checked={config.ux.offersSectionEnabled}
          onChange={(e) => setUx({ offersSectionEnabled: e.target.checked })}
          className="w-5 h-5 mt-1"
        />
      </label>

      <label className="flex items-start justify-between gap-3 border rounded-lg px-3 py-2">
        <div className="flex-1">
          <div className="text-sm font-semibold">مجموعة اليوم تلقائيًا</div>
          <div className="text-[11px] text-muted-foreground">تتغير المجموعة المعروضة للعميل يوميًا بالتناوب حسب توقيت اليمن، ويمكنه اختيار غيرها.</div>
        </div>
        <input
          type="checkbox"
          checked={config.ux.dailyCategoryRotation}
          onChange={(e) => setUx({ dailyCategoryRotation: e.target.checked })}
          className="w-5 h-5 mt-1"
        />
      </label>

      <div className="flex items-center gap-2 border rounded-lg px-3 h-10">
        <Search className="w-4 h-4 text-muted-foreground shrink-0" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ابحث باسم الصنف أو رقمه…"
          className="flex-1 min-w-0 bg-transparent text-sm focus:outline-none"
        />
        <span className="text-[11px] font-bold text-muted-foreground shrink-0">مميز: {featuredCount}</span>
      </div>

      <div className="max-h-80 overflow-y-auto divide-y border rounded-lg">
        {filtered.map((r) => (
          <button
            key={r.id}
            type="button"
            disabled={busy === r.id}
            onClick={() => toggle(r)}
            className="w-full flex items-center gap-2 px-3 py-2 text-right hover:bg-muted transition disabled:opacity-50"
          >
            <Star className={`w-4 h-4 shrink-0 ${r.is_featured ? "fill-current text-gold" : "text-muted-foreground"}`} />
            <span className="flex-1 min-w-0 truncate text-sm font-semibold">{r.name}</span>
            <span className="text-[11px] text-muted-foreground shrink-0">{r.sku ?? "—"}</span>
          </button>
        ))}
        {filtered.length === 0 && <p className="text-center text-xs text-muted-foreground py-6">لا توجد نتائج</p>}
      </div>
    </div>
  );
}
