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
import { readSheetRecords, writeSheetFile } from "@/lib/platform/sheets";
import { ALL_TIERS, TIER_LABEL } from "@/lib/tiers";
import type { Tier } from "@/hooks/use-auth";
import { logAudit } from "@/lib/audit";
import Countdown from "@/components/Countdown";
import { optimizeImage } from "@/lib/image-optimize";
import { runImportJob } from "@/lib/import-upsert";
/* ============================ PRODUCTS TAB ============================ */

export interface ProductRow {
  id: string; name: string; description: string | null; image_url: string | null; stock: number;
  unit: string | null; is_active: boolean; is_featured: boolean; category_id: string | null;
  sku: string | null; barcode: string | null; low_stock_threshold: number | null;
  product_prices: { tier: Tier; price: number }[];
  categories?: { name: string } | null;
}

export function ProductsTab() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Partial<ProductRow> | null>(null);
  const [q, setQ] = useState("");
  const [catFilter, setCatFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive" | "low" | "out">("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const { data: products, isFetching, refetch } = useQuery({
    queryKey: ["admin-products"],
    queryFn: async () => (await supabase
      .from("products")
      .select("*,product_prices(tier,price),categories(name)")
      .order("sku", { ascending: true, nullsFirst: false })).data as any[] ?? [],
  });
  const { data: cats } = useQuery({
    queryKey: ["categories"],
    queryFn: () => categoriesRepo.list(),
  });

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (products ?? []).filter((p: any) => {
      if (s && !(`${p.name} ${p.sku ?? ""} ${p.barcode ?? ""}`.toLowerCase().includes(s))) return false;
      if (catFilter && p.category_id !== catFilter) return false;
      const thr = p.low_stock_threshold ?? 5;
      if (statusFilter === "active" && !p.is_active) return false;
      if (statusFilter === "inactive" && p.is_active) return false;
      if (statusFilter === "out" && p.stock > 0) return false;
      if (statusFilter === "low" && (p.stock > thr || p.stock <= 0)) return false;
      return true;
    });
  }, [products, q, catFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);
  useEffect(() => { if (page > totalPages) setPage(1); }, [totalPages, page]);

  const allPagedSelected = paged.length > 0 && paged.every((p: any) => selected.has(p.id));
  const toggleSelectAllPaged = () => {
    const next = new Set(selected);
    if (allPagedSelected) paged.forEach((p: any) => next.delete(p.id));
    else paged.forEach((p: any) => next.add(p.id));
    setSelected(next);
  };
  const toggleOne = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelected(next);
  };
  const clearSelection = () => setSelected(new Set());

  const del = async (id: string) => {
    if (!confirm("حذف المنتج؟")) return;
    try { await productsRepo.remove(id); } catch (e) { return toast.error(describeError(e)); }
    await logAudit("delete", "product", id);
    toast.success("تم الحذف");
    qc.invalidateQueries({ queryKey: ["admin-products"] });
  };
  const toggleActive = async (id: string, is_active: boolean) => {
    await productsRepo.update(id, { is_active: !is_active });
    qc.invalidateQueries({ queryKey: ["admin-products"] });
  };

  const toggleVisible = async (id: string, is_customer_visible: boolean) => {
    await productsRepo.update(id, { is_customer_visible: !is_customer_visible });
    qc.invalidateQueries({ queryKey: ["admin-products"] });
  };

  const bulkAction = async (kind: "activate" | "deactivate" | "delete" | "feature" | "unfeature" | "show" | "hide") => {
    const ids = Array.from(selected);
    if (!ids.length) return;
    if (kind === "delete" && !confirm(`حذف ${ids.length} منتج؟ لا يمكن التراجع.`)) return;
    try {
      if (kind === "delete") await productsRepo.removeMany(ids);
      else if (kind === "activate") await productsRepo.updateMany(ids, { is_active: true });
      else if (kind === "deactivate") await productsRepo.updateMany(ids, { is_active: false });
      else if (kind === "feature") await productsRepo.updateMany(ids, { is_featured: true });
      else if (kind === "unfeature") await productsRepo.updateMany(ids, { is_featured: false });
      else if (kind === "show") await productsRepo.updateMany(ids, { is_customer_visible: true });
      else await productsRepo.updateMany(ids, { is_customer_visible: false });
    } catch (e) {
      return toast.error(describeError(e));
    }
    await logAudit(`bulk_${kind}`, "product", undefined, { count: ids.length });
    toast.success(`تم على ${ids.length} منتج`);
    clearSelection();
    qc.invalidateQueries({ queryKey: ["admin-products"] });
  };

  const exportExcel = async () => {
    const aoa: any[][] = [["ID", "الاسم", "الوصف", "التصنيف", "رقم الصنف", "الباركود", "الوحدة", "المخزون", "حد التنبيه", "نشط", "مميز", TIER_LABEL.wholesale_wholesale, TIER_LABEL.wholesale, TIER_LABEL.retail]];
    for (const p of (products ?? []) as any[]) {
      const pp: any = { wholesale_wholesale: 0, wholesale: 0, retail: 0 };
      (p.product_prices ?? []).forEach((x: any) => { pp[x.tier] = x.price; });
      aoa.push([p.id, p.name, p.description ?? "", p.categories?.name ?? "", p.sku ?? "", p.barcode ?? "", p.unit ?? "", p.stock, p.low_stock_threshold ?? 5, p.is_active ? 1 : 0, p.is_featured ? 1 : 0, pp.wholesale_wholesale, pp.wholesale, pp.retail]);
    }
    await writeSheetFile([{ name: "المنتجات", aoa }], `products-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const fileRef = useRef<HTMLInputElement>(null);
  const importExcel = async (file: File) => {
    try {
      const rows: any[] = await readSheetRecords(file);
      let matched = 0;
      for (const r of rows) {
        const name = String(r["الاسم"] ?? r["name"] ?? "").trim();
        if (!name) continue;
        const catName = String(r["التصنيف"] ?? r["category"] ?? "").trim();
        const cat = (cats ?? []).find((c: any) => c.name === catName);
        const payload: any = {
          name,
          description: r["الوصف"] ?? r["description"] ?? null,
          sku: r["رقم الصنف"] ?? r["SKU"] ?? r["sku"] ?? null,
          barcode: r["الباركود"] ?? r["barcode"] ?? null,
          unit: r["الوحدة"] ?? r["unit"] ?? "قطعة",
          stock: Number(r["المخزون"] ?? r["stock"] ?? 0),
          low_stock_threshold: Number(r["حد التنبيه"] ?? 5),
          is_active: Number(r["نشط"] ?? 1) === 1,
          is_featured: Number(r["مميز"] ?? 0) === 1,
          category_id: cat?.id ?? null,
        };
        const id = r["ID"] || r["id"];
        let productId = id;
        if (id) {
          await productsRepo.update(id, payload);
        } else {
          const created = await productsRepo.create(payload);
          productId = created?.id;
        }
        if (productId) {
          const priceRows = [
            { product_id: productId, tier: "wholesale_wholesale" as Tier, price: Number(r[TIER_LABEL.wholesale_wholesale] ?? 0) },
            { product_id: productId, tier: "wholesale" as Tier, price: Number(r[TIER_LABEL.wholesale] ?? 0) },
            { product_id: productId, tier: "retail" as Tier, price: Number(r[TIER_LABEL.retail] ?? 0) },
          ];
          await runImportJob({ client: supabase, table: "product_prices", rows: priceRows, source: "ui", notes: "catalog:product_import" });
        }
        matched++;
      }
      await logAudit("products_import", "product", undefined, { count: matched });
      toast.success(`تم استيراد ${matched} منتج`);
      qc.invalidateQueries({ queryKey: ["admin-products"] });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-48">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث بالاسم / SKU / الباركود..." className="w-full h-10 rounded-lg border bg-background pr-9 pl-3" />
        </div>
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="h-10 rounded-lg border bg-background px-3 text-sm">
          <option value="">كل التصنيفات</option>
          {(cats ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)} className="h-10 rounded-lg border bg-background px-3 text-sm">
          <option value="all">كل الحالات</option>
          <option value="active">نشط</option>
          <option value="inactive">موقوف</option>
          <option value="low">مخزون منخفض</option>
          <option value="out">نافذ</option>
        </select>
        <button onClick={() => refetch()} className="h-10 px-3 rounded-lg border font-semibold text-sm flex items-center gap-1 hover:bg-muted"><RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} /> تحديث</button>
        <button onClick={() => void exportExcel()} className="h-10 px-3 rounded-lg border font-semibold text-sm flex items-center gap-1 hover:bg-muted"><Download className="w-4 h-4" /> تصدير</button>
        <label className="h-10 px-3 rounded-lg border font-semibold text-sm flex items-center gap-1 hover:bg-muted cursor-pointer">
          <Upload className="w-4 h-4" /> استيراد
          <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importExcel(f); }} />
        </label>
        <button onClick={() => setEditing({})} className="h-10 px-4 rounded-lg bg-primary text-primary-foreground font-semibold text-sm flex items-center gap-1"><Plus className="w-4 h-4" /> منتج جديد</button>
      </div>

      {selected.size > 0 && (
        <div className="bg-primary/10 border border-primary/30 rounded-xl p-3 flex flex-wrap gap-2 items-center">
          <span className="font-semibold text-sm">تم تحديد {selected.size} منتج</span>
          <div className="flex flex-wrap gap-2 mr-auto">
            <button onClick={() => bulkAction("activate")} className="h-8 px-3 rounded border bg-card text-sm font-semibold">تفعيل</button>
            <button onClick={() => bulkAction("deactivate")} className="h-8 px-3 rounded border bg-card text-sm font-semibold">إيقاف</button>
            <button onClick={() => bulkAction("feature")} className="h-8 px-3 rounded border bg-card text-sm font-semibold">تمييز</button>
            <button onClick={() => bulkAction("unfeature")} className="h-8 px-3 rounded border bg-card text-sm font-semibold">إلغاء التمييز</button>
            <button onClick={() => bulkAction("show")} className="h-8 px-3 rounded border bg-card text-sm font-semibold">عرض للعميل</button>
            <button onClick={() => bulkAction("hide")} className="h-8 px-3 rounded border bg-card text-sm font-semibold">إخفاء عن العميل</button>
            <button onClick={() => bulkAction("delete")} className="h-8 px-3 rounded bg-destructive text-destructive-foreground text-sm font-semibold">حذف</button>
            <button onClick={clearSelection} className="h-8 px-3 rounded text-sm">إلغاء التحديد</button>
          </div>
        </div>
      )}

      <div className="bg-card border rounded-2xl overflow-hidden">
        <div className="p-2 border-b flex items-center gap-2 text-xs bg-muted/40">
          <button onClick={toggleSelectAllPaged} className="flex items-center gap-1 font-semibold px-2 py-1 hover:bg-muted rounded">
            {allPagedSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />} تحديد الكل في الصفحة
          </button>
          <span className="text-muted-foreground">— {filtered.length} منتج</span>
        </div>
        <div className="divide-y">
          {paged.map((p: any) => (
            <div key={p.id} className="p-3 flex items-center gap-3">
              <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggleOne(p.id)} className="w-4 h-4" />
              <div className="w-14 h-14 bg-muted rounded-lg overflow-hidden shrink-0">
                {p.image_url ? <img src={p.image_url} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center"><ImageIcon className="w-5 h-5 text-muted-foreground" /></div>}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate flex items-center gap-1">
                  {p.name}
                  {p.is_featured && <span className="text-[10px] bg-gold text-white px-1.5 py-0.5 rounded">مميز</span>}
                  {!p.is_active && <span className="text-[10px] bg-muted-foreground/20 px-1.5 py-0.5 rounded">موقوف</span>}
                  {p.is_customer_visible === false && <span className="text-[10px] bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded">مخفي للعميل</span>}
                  {p.stock <= 0 && <span className="text-[10px] bg-destructive text-destructive-foreground px-1.5 py-0.5 rounded">نافذ</span>}
                  {p.stock > 0 && p.stock <= (p.low_stock_threshold ?? 5) && <span className="text-[10px] bg-gold/30 text-gold px-1.5 py-0.5 rounded flex items-center gap-0.5"><AlertTriangle className="w-2.5 h-2.5" /> منخفض</span>}
                </div>
                <div className="text-xs text-muted-foreground">{p.categories?.name || "بدون تصنيف"} · مخزون: {p.stock}</div>
                <div className="text-xs mt-1 flex flex-wrap gap-2">
                  {ALL_TIERS.map((t) => {
                    const pr = p.product_prices?.find((x: any) => x.tier === t);
                    return <span key={t} className="bg-muted px-2 py-0.5 rounded">{TIER_LABEL[t]}: {pr?.price ?? "-"}</span>;
                  })}
                </div>
              </div>
              <div className="flex flex-col gap-1 shrink-0">
                <button onClick={() => setEditing(p)} className="text-xs px-2 py-1 rounded border hover:bg-muted flex items-center gap-1"><Pencil className="w-3 h-3" /> تعديل</button>
                <button onClick={() => toggleActive(p.id, p.is_active)} className="text-xs px-2 py-1 rounded border hover:bg-muted">{p.is_active ? "إيقاف" : "تفعيل"}</button>
                <button onClick={() => toggleVisible(p.id, p.is_customer_visible ?? true)} className="text-xs px-2 py-1 rounded border hover:bg-muted">{p.is_customer_visible === false ? "إظهار للعميل" : "إخفاء عن العميل"}</button>
                <button onClick={() => del(p.id)} className="text-xs px-2 py-1 rounded text-destructive hover:bg-destructive/10"><Trash2 className="w-3 h-3 inline" /></button>
              </div>
            </div>
          ))}
          {!paged.length && <div className="p-8 text-center text-muted-foreground text-sm">لا توجد منتجات مطابقة</div>}
        </div>
        {totalPages > 1 && (
          <div className="p-3 border-t flex items-center justify-center gap-2 text-sm">
            <button disabled={page === 1} onClick={() => setPage(page - 1)} className="px-3 h-8 rounded border disabled:opacity-40">السابق</button>
            <span>صفحة {page} من {totalPages}</span>
            <button disabled={page === totalPages} onClick={() => setPage(page + 1)} className="px-3 h-8 rounded border disabled:opacity-40">التالي</button>
          </div>
        )}
      </div>

      {editing && <ProductForm product={editing} cats={cats ?? []} onClose={() => setEditing(null)} onSaved={() => { qc.invalidateQueries({ queryKey: ["admin-products"] }); setEditing(null); }} />}
    </div>
  );
}

function ProductForm({ product, cats, onClose, onSaved }: { product: Partial<ProductRow>; cats: any[]; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(product.name ?? "");
  const [description, setDescription] = useState(product.description ?? "");
  const [stock, setStock] = useState(product.stock ?? 0);
  const [unit, setUnit] = useState(product.unit ?? "قطعة");
  const [categoryId, setCategoryId] = useState<string | null>(product.category_id ?? null);
  const [isFeatured, setIsFeatured] = useState(product.is_featured ?? false);
  const [image, setImage] = useState<string | null>(product.image_url ?? null);
  const [uploading, setUploading] = useState(false);
  const [sku, setSku] = useState(product.sku ?? "");
  const [barcode, setBarcode] = useState(product.barcode ?? "");
  const [lowStock, setLowStock] = useState(product.low_stock_threshold ?? 5);
  const [prices, setPrices] = useState<Record<Tier, number>>(() => {
    const map: Record<Tier, number> = { wholesale_wholesale: 0, wholesale: 0, retail: 0 };
    (product.product_prices ?? []).forEach((p: any) => { map[p.tier as Tier] = Number(p.price); });
    return map;
  });
  const [busy, setBusy] = useState(false);

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const { file: opt } = await optimizeImage(file, { maxWidth: 1400, maxHeight: 1400, quality: 0.82 });
      const path = `${crypto.randomUUID()}.${opt.name.split(".").pop()}`;
      const { error } = await supabase.storage.from("product-images").upload(path, opt, { contentType: opt.type, cacheControl: "31536000" });
      if (error) { setUploading(false); return toast.error(error.message); }
      const { data } = await supabase.storage.from("product-images").createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
      setImage(data?.signedUrl ?? null);
    } catch (e: any) {
      toast.error(e?.message || "فشل تحسين الصورة");
    } finally { setUploading(false); }
  };

  const save = async () => {
    if (!name.trim()) return toast.error("أدخل اسم المنتج");
    setBusy(true);
    try {
      let id = product.id;
      const payload = {
        name: name.trim(), description: description || null, image_url: image, stock: Number(stock),
        unit: unit || "قطعة", category_id: categoryId, is_featured: isFeatured, is_active: true,
        sku: sku.trim() || null, barcode: barcode.trim() || null,
        low_stock_threshold: Number(lowStock) || 5,
      };
      if (id) {
        await productsRepo.update(id, payload);
      } else {
        const created = await productsRepo.create(payload);
        id = created.id;
      }
      const rows = ALL_TIERS.map((t) => ({ product_id: id!, tier: t, price: Number(prices[t]) || 0 }));
      await runImportJob({ client: supabase, table: "product_prices", rows, source: "ui", notes: "catalog:product_editor" });
      toast.success("تم الحفظ");
      onSaved();
    } catch (e: any) {
      toast.error(e.message);
    } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 bg-card p-4 border-b flex items-center justify-between">
          <h3 className="font-bold">{product.id ? "تعديل منتج" : "منتج جديد"}</h3>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="p-4 space-y-3">
          <div>
            <label className="text-sm font-medium">الصورة</label>
            <div className="mt-1 flex items-center gap-3">
              <div className="w-20 h-20 bg-muted rounded-lg overflow-hidden">
                {image ? <img src={image} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center"><ImageIcon className="w-6 h-6 text-muted-foreground" /></div>}
              </div>
              <label className="cursor-pointer h-10 px-3 rounded-lg border font-semibold text-sm flex items-center gap-1 hover:bg-muted">
                <Upload className="w-4 h-4" /> {uploading ? "..." : image ? "استبدال الصورة" : "رفع صورة"}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} />
              </label>
              {image && (
                <button
                  type="button"
                  onClick={() => { setImage(null); toast.message("سيتم حذف الصورة عند الحفظ"); }}
                  className="h-10 px-3 rounded-lg border border-destructive/40 text-destructive font-semibold text-sm flex items-center gap-1 hover:bg-destructive/10"
                >
                  <Trash2 className="w-4 h-4" /> حذف الصورة
                </button>
              )}
            </div>

          </div>
          <TextInput label="الاسم" value={name} onChange={setName} />
          <div>
            <label className="text-sm font-medium">الوصف</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full min-h-16 rounded-lg border bg-background p-2" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextInput label="المخزون" value={String(stock)} onChange={(v) => setStock(Number(v))} type="number" />
            <TextInput label="الوحدة" value={unit} onChange={setUnit} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextInput label="رقم الصنف" value={sku} onChange={setSku} />
            <TextInput label="الباركود" value={barcode} onChange={setBarcode} />
          </div>
          <TextInput label="حد التنبيه للمخزون" value={String(lowStock)} onChange={(v) => setLowStock(Number(v))} type="number" />
          <div>
            <label className="text-sm font-medium">التصنيف</label>
            <select value={categoryId ?? ""} onChange={(e) => setCategoryId(e.target.value || null)} className="mt-1 w-full h-11 rounded-lg border bg-background px-3">
              <option value="">— بدون —</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="border rounded-lg p-3 space-y-2">
            <div className="text-sm font-bold">الأسعار الثلاثية</div>
            {ALL_TIERS.map((t) => (
              <div key={t} className="flex items-center gap-2">
                <span className="text-sm w-24">{TIER_LABEL[t]}</span>
                <input type="number" step="0.01" value={prices[t]} onFocus={(e) => e.target.select()} onChange={(e) => setPrices({ ...prices, [t]: Number(e.target.value) })} className="flex-1 h-9 rounded border bg-background px-2" />
              </div>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} /> منتج مميز
          </label>
        </div>
        <div className="sticky bottom-0 bg-card p-4 border-t flex gap-2">
          <button onClick={onClose} className="flex-1 h-11 rounded-lg border font-semibold">إلغاء</button>
          <button disabled={busy} onClick={save} className="flex-1 h-11 rounded-lg bg-primary text-primary-foreground font-semibold disabled:opacity-60 flex items-center justify-center gap-1">
            <Save className="w-4 h-4" /> {busy ? "..." : "حفظ"}
          </button>
        </div>
      </div>
    </div>
  );
}

function TextInput({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (v: string) => void; type?: string }) {
  return (
    <div>
      <label className="text-sm font-medium">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={(e) => { if (type === "number") e.target.select(); }}
        className="mt-1 w-full h-11 rounded-lg border bg-background px-3 focus:outline-none focus:ring-2 focus:ring-ring"
      />
    </div>
  );
}
