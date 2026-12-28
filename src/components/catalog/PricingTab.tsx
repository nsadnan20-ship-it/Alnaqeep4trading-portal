/**
 * جزء من صفحة إدارة الأصناف — قُسِّمت في المرحلة السادسة (بند 6).
 * السلوك والمسار والمعاملات كما هي تمامًا؛ التقسيم عرضي/تنظيمي فقط.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { productsRepo, categoriesRepo, describeError } from "@/lib/data";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Plus, Trash2, X, Upload, Image as ImageIcon, AlertTriangle,
  Download, Save, Search, RefreshCw, Filter, CheckSquare, Square,
  Package, DollarSign, Tags, Megaphone, Pencil,
} from "lucide-react";
import { readSheetMatrix, writeSheetFile } from "@/lib/platform/sheets";
import { ALL_TIERS, TIER_LABEL } from "@/lib/tiers";
import type { Tier } from "@/hooks/use-auth";
import { logAudit } from "@/lib/audit";
import Countdown from "@/components/Countdown";
import { optimizeImage } from "@/lib/image-optimize";
import { runImportJob } from "@/lib/import-upsert";
/* ============================ PRICING & STOCK TAB ============================ */

type PriceRow = { id: string; name: string; sku: string | null; barcode: string | null; category: string; stock: number; prices: Record<Tier, number> };
const LOW_THRESHOLD = 50;
function stockStatus(stock: number): { label: string; cls: string } {
  if (stock <= 0) return { label: "غير متوفر", cls: "bg-destructive/15 text-destructive" };
  if (stock < LOW_THRESHOLD) return { label: "مشارف على النفاذ", cls: "bg-gold/20 text-gold" };
  return { label: "متوفر", cls: "bg-primary/10 text-primary" };
}

export function PricingTab() {
  const qc = useQueryClient();
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["pricing-grid"],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("id,name,sku,barcode,stock,categories(name),product_prices(tier,price)")
        .is("deleted_at", null)
        .order("sku", { ascending: true, nullsFirst: false });
      return (data ?? []) as any[];
    },
  });

  const [rows, setRows] = useState<PriceRow[]>([]);
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!data) return;
    setRows(data.map((p: any) => {
      const prices: Record<Tier, number> = { wholesale_wholesale: 0, wholesale: 0, retail: 0 };
      (p.product_prices ?? []).forEach((pp: any) => { prices[pp.tier as Tier] = Number(pp.price); });
      return { id: p.id, name: p.name, sku: p.sku, barcode: p.barcode, category: p.categories?.name ?? "-", stock: Number(p.stock) || 0, prices };
    }));
    setDirty(new Set());
  }, [data]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return rows;
    return rows.filter((r) => r.name.toLowerCase().includes(s) || (r.sku ?? "").toLowerCase().includes(s) || (r.barcode ?? "").includes(s) || r.category.toLowerCase().includes(s));
  }, [rows, q]);

  const setPrice = (id: string, tier: Tier, val: number) => {
    setRows((prev) => prev.map((r) => r.id === id ? { ...r, prices: { ...r.prices, [tier]: val } } : r));
    setDirty((prev) => new Set(prev).add(id));
  };
  const setStock = (id: string, val: number) => {
    setRows((prev) => prev.map((r) => r.id === id ? { ...r, stock: Math.max(0, val) } : r));
    setDirty((prev) => new Set(prev).add(id));
  };

  const saveAll = async () => {
    if (!dirty.size) return toast.info("لا توجد تغييرات");
    setBusy(true);
    const changed = rows.filter((r) => dirty.has(r.id));
    const payload = changed.flatMap((r) => ALL_TIERS.map((t) => ({ product_id: r.id, tier: t, price: Number(r.prices[t]) || 0 })));
    try {
      await runImportJob({ client: supabase, table: "product_prices", rows: payload, source: "ui", notes: "pricing:bulk_save" });
    } catch (err: any) { setBusy(false); return toast.error(err?.message ?? String(err)); }
    for (const r of changed) {
      try { await productsRepo.setStock(r.id, r.stock); }
      catch (e) { setBusy(false); return toast.error(describeError(e)); }
    }
    setBusy(false);
    await logAudit("pricing_bulk_update", "product_prices", undefined, { count: changed.length });
    toast.success(`تم حفظ ${changed.length} منتج`);
    qc.invalidateQueries({ queryKey: ["pricing-grid"] });
    qc.invalidateQueries({ queryKey: ["admin-products"] });
  };

  const exportExcel = async () => {
    const aoa: any[][] = [["ID", "الاسم", "رقم الصنف", "الباركود", "التصنيف", "المخزون", TIER_LABEL.wholesale_wholesale, TIER_LABEL.wholesale, TIER_LABEL.retail]];
    for (const r of rows) aoa.push([r.id, r.name, r.sku ?? "", r.barcode ?? "", r.category, r.stock, r.prices.wholesale_wholesale, r.prices.wholesale, r.prices.retail]);
    await writeSheetFile([{ name: "التسعيرة", aoa }], `pricing-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const importExcel = async (file: File) => {
    setBusy(true);
    try {
      const json: any[] = await readSheetMatrix(file);
      const header: string[] = (json[0] ?? []).map((h: any) => String(h).trim());
      const dataRows = json.slice(1);
      const byId = new Map(rows.map((r) => [r.id, r]));
      const bySku = new Map(rows.filter((r) => r.sku).map((r) => [r.sku!.toLowerCase(), r]));
      const byName = new Map(rows.map((r) => [r.name.trim().toLowerCase(), r]));
      const idx = {
        id: header.findIndex((h) => /^id|معرّف|معرف/i.test(h)),
        name: header.findIndex((h) => /name|الاسم|اسم/i.test(h)),
        sku: header.findIndex((h) => /sku/i.test(h)),
        stock: header.findIndex((h) => /stock|المخزون|الكمية/i.test(h)),
        ww: header.findIndex((h) => h === TIER_LABEL.wholesale_wholesale || /wholesale_wholesale/i.test(h)),
        w: header.findIndex((h) => h === TIER_LABEL.wholesale || /^wholesale$/i.test(h)),
        r: header.findIndex((h) => h === TIER_LABEL.retail || /retail/i.test(h)),
      };
      if (idx.ww < 0 || idx.w < 0 || idx.r < 0) { toast.error("أعمدة الأسعار غير موجودة"); setBusy(false); return; }
      let matched = 0;
      const updates: { product_id: string; tier: Tier; price: number }[] = [];
      const stockUpdates: { id: string; stock: number }[] = [];
      const newRows = [...rows];
      for (const row of dataRows) {
        if (!row || !row.length) continue;
        const id = idx.id >= 0 ? String(row[idx.id] ?? "").trim() : "";
        const name = idx.name >= 0 ? String(row[idx.name] ?? "").trim() : "";
        const sku = idx.sku >= 0 ? String(row[idx.sku] ?? "").trim() : "";
        const target = (id && byId.get(id)) || (sku && bySku.get(sku.toLowerCase())) || (name && byName.get(name.toLowerCase()));
        if (!target) continue;
        const ww = Number(row[idx.ww]) || 0, w = Number(row[idx.w]) || 0, r = Number(row[idx.r]) || 0;
        const stock = idx.stock >= 0 ? Math.max(0, Number(row[idx.stock]) || 0) : target.stock;
        updates.push({ product_id: target.id, tier: "wholesale_wholesale", price: ww }, { product_id: target.id, tier: "wholesale", price: w }, { product_id: target.id, tier: "retail", price: r });
        if (idx.stock >= 0) stockUpdates.push({ id: target.id, stock });
        const rowIdx = newRows.findIndex((n) => n.id === target.id);
        if (rowIdx >= 0) newRows[rowIdx] = { ...newRows[rowIdx], stock, prices: { wholesale_wholesale: ww, wholesale: w, retail: r } };
        matched++;
      }
      if (!matched) { toast.error("لم تتم مطابقة أي منتج"); setBusy(false); return; }
      await runImportJob({ client: supabase, table: "product_prices", rows: updates, source: "ui", notes: "pricing:excel_import" });
      for (const s of stockUpdates) await productsRepo.setStock(s.id, s.stock);
      await logAudit("pricing_import", "product_prices", undefined, { count: matched });
      setRows(newRows); setDirty(new Set());
      toast.success(`تم استيراد ${matched} منتج`);
      qc.invalidateQueries({ queryKey: ["pricing-grid"] });
    } catch (e: any) { toast.error(e.message); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <p className="text-xs text-muted-foreground">عدّل الأسعار الثلاثية وكميات المخزون مباشرة. عند وصول الكمية أقل من {LOW_THRESHOLD} يظهر تنبيه "مشارف على النفاذ".</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => refetch()} className="h-9 px-3 rounded-lg border font-semibold text-sm flex items-center gap-1 hover:bg-muted"><RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} /> تحديث</button>
          <button onClick={() => void exportExcel()} className="h-9 px-3 rounded-lg border font-semibold text-sm flex items-center gap-1 hover:bg-muted"><Download className="w-4 h-4" /> تصدير</button>
          <label className="h-9 px-3 rounded-lg border font-semibold text-sm flex items-center gap-1 hover:bg-muted cursor-pointer">
            <Upload className="w-4 h-4" /> استيراد
            <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importExcel(f); }} />
          </label>
          <button disabled={busy || !dirty.size} onClick={saveAll} className="h-9 px-3 rounded-lg bg-primary text-primary-foreground font-bold text-sm flex items-center gap-1 disabled:opacity-50">
            <Save className="w-4 h-4" /> حفظ {dirty.size ? `(${dirty.size})` : ""}
          </button>
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث بالاسم / SKU / الباركود / التصنيف..." className="w-full h-10 rounded-lg border bg-background pr-9 pl-3" />
      </div>

      <div className="bg-card border rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted sticky top-0">
              <tr>
                <th className="p-2 text-right whitespace-nowrap">الاسم</th>
                <th className="p-2 text-right whitespace-nowrap hidden md:table-cell">التصنيف</th>
                <th className="p-2 whitespace-nowrap">المخزون</th>
                <th className="p-2 whitespace-nowrap">الحالة</th>
                <th className="p-2 whitespace-nowrap">{TIER_LABEL.wholesale_wholesale}</th>
                <th className="p-2 whitespace-nowrap">{TIER_LABEL.wholesale}</th>
                <th className="p-2 whitespace-nowrap">{TIER_LABEL.retail}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((r) => {
                const st = stockStatus(r.stock);
                return (
                  <tr key={r.id} className={dirty.has(r.id) ? "bg-gold/10" : ""}>
                    <td className="p-2 font-semibold">{r.name}</td>
                    <td className="p-2 hidden md:table-cell text-muted-foreground">{r.category}</td>
                    <td className="p-1.5"><input type="number" min={0} step={1} value={r.stock} onFocus={(e) => e.target.select()} onChange={(e) => setStock(r.id, Number(e.target.value))} className="w-20 h-9 rounded border bg-background px-2 text-center" /></td>
                    <td className="p-2 text-center"><span className={`text-[11px] font-bold px-2 py-1 rounded-full ${st.cls}`}>{st.label}</span></td>
                    {ALL_TIERS.map((t) => (
                      <td key={t} className="p-1.5"><input type="number" step="0.01" value={r.prices[t]} onFocus={(e) => e.target.select()} onChange={(e) => setPrice(r.id, t, Number(e.target.value))} className="w-24 h-9 rounded border bg-background px-2 text-center" /></td>
                    ))}
                  </tr>
                );
              })}
              {!filtered.length && !isLoading && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">لا توجد منتجات</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

