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
/* ============================ CATEGORIES TAB ============================ */

export function CategoriesTab() {
  const qc = useQueryClient();
  const [newName, setNewName] = useState("");
  const [newParentId, setNewParentId] = useState<string>("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editingParent, setEditingParent] = useState<string>("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: cats, refetch, isFetching } = useQuery({
    queryKey: ["categories-full"],
    queryFn: async () =>
      (await (supabase as any).from("categories").select("*,products(count)").order("sort_order")).data ?? [],
  });

  const list: any[] = cats ?? [];
  const roots = useMemo(() => list.filter((c) => !c.parent_id), [list]);
  const childrenOf = (pid: string) => list.filter((c) => c.parent_id === pid);
  const productCount = (c: any) => c.products?.[0]?.count ?? 0;

  const matches = (c: any) => !search.trim() || c.name.toLowerCase().includes(search.trim().toLowerCase());
  const visibleRoots = useMemo(() => {
    if (!search.trim()) return roots;
    return roots.filter((r) => matches(r) || childrenOf(r.id).some(matches));
  }, [roots, list, search]);

  const toggleSel = (id: string) => {
    const n = new Set(selected);
    n.has(id) ? n.delete(id) : n.add(id);
    setSelected(n);
  };
  const toggleAll = () => {
    if (selected.size === list.length) setSelected(new Set());
    else setSelected(new Set(list.map((c) => c.id)));
  };
  const toggleExpand = (id: string) => {
    const n = new Set(expanded);
    n.has(id) ? n.delete(id) : n.add(id);
    setExpanded(n);
  };

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["categories-full"] });
    qc.invalidateQueries({ queryKey: ["categories"] });
  };

  const add = async () => {
    if (!newName.trim()) return;
    const parent_id = newParentId || null;
    const siblings = list.filter((c) => (c.parent_id ?? null) === parent_id);
    const sort_order = siblings.length ? Math.max(...siblings.map((s) => s.sort_order ?? 0)) + 1 : 1;
    const { error } = await (supabase as any).from("categories").insert({ name: newName.trim(), parent_id, sort_order });
    if (error) return toast.error(error.message);
    setNewName(""); setNewParentId("");
    toast.success("تم الإضافة"); invalidate();
  };

  const addSubTo = async (parentId: string) => {
    const name = prompt("اسم التصنيف الفرعي:");
    if (!name?.trim()) return;
    const siblings = childrenOf(parentId);
    const sort_order = siblings.length ? Math.max(...siblings.map((s) => s.sort_order ?? 0)) + 1 : 1;
    const { error } = await (supabase as any).from("categories").insert({ name: name.trim(), parent_id: parentId, sort_order });
    if (error) return toast.error(error.message);
    setExpanded(new Set([...expanded, parentId]));
    toast.success("تم الإضافة"); invalidate();
  };

  const saveEdit = async (id: string) => {
    if (!editingName.trim()) return;
    const parent_id = editingParent || null;
    if (parent_id === id) return toast.error("لا يمكن اختيار التصنيف نفسه كأب");
    const { error } = await (supabase as any).from("categories").update({ name: editingName.trim(), parent_id }).eq("id", id);
    if (error) return toast.error(error.message);
    setEditingId(null);
    toast.success("تم الحفظ"); invalidate();
  };

  const del = async (id: string) => {
    const c = list.find((x) => x.id === id);
    if (!c) return;
    const count = productCount(c);
    const subs = childrenOf(id);
    if (subs.length > 0) return toast.error(`لا يمكن الحذف — يحتوي على ${subs.length} تصنيف فرعي`);
    if (count > 0) {
      const move = confirm(`يحتوي على ${count} منتج. اضغط موافق لنقلها إلى "بدون تصنيف" ثم الحذف، أو إلغاء.`);
      if (!move) return;
      try { await categoriesRepo.detachProducts(id); } catch (e) { return toast.error(describeError(e)); }
    } else {
      if (!confirm("حذف التصنيف؟")) return;
    }
    const { error } = await (supabase as any).from("categories").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("تم الحذف"); invalidate();
  };

  const uploadCategoryImage = async (id: string, file: File) => {
    try {
      const { file: opt } = await optimizeImage(file, { maxWidth: 1200, maxHeight: 1200, quality: 0.82 });
      const path = `categories/${id}-${crypto.randomUUID()}.${opt.name.split(".").pop()}`;
      const { error } = await supabase.storage.from("product-images").upload(path, opt, { upsert: false, contentType: opt.type, cacheControl: "31536000" });
      if (error) return toast.error(error.message);
      const { data } = await supabase.storage.from("product-images").createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
      const url = data?.signedUrl ?? null;
      if (!url) return toast.error("تعذّر إنشاء رابط الصورة");
      const { error: e2 } = await (supabase as any).from("categories").update({ image_url: url }).eq("id", id);
      if (e2) return toast.error(e2.message);
      toast.success("تم رفع الصورة"); invalidate();
    } catch (e: any) { toast.error(e?.message || "فشل تحسين الصورة"); }
  };

  const clearCategoryImage = async (id: string) => {
    if (!confirm("إزالة صورة التصنيف؟")) return;
    const { error } = await (supabase as any).from("categories").update({ image_url: null }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("تمت الإزالة"); invalidate();
  };

  const bulkDelete = async () => {
    if (!selected.size) return;
    if (!confirm(`حذف ${selected.size} تصنيف؟ لن يتم حذف التصنيفات التي تحتوي على منتجات أو فروع.`)) return;
    let ok = 0, skip = 0;
    for (const id of selected) {
      const c = list.find((x) => x.id === id);
      if (!c) continue;
      if (childrenOf(id).length > 0 || productCount(c) > 0) { skip++; continue; }
      const { error } = await (supabase as any).from("categories").delete().eq("id", id);
      if (!error) ok++; else skip++;
    }
    toast.success(`تم حذف ${ok} — تم تخطي ${skip}`);
    setSelected(new Set()); invalidate();
  };

  const exportExcel = async () => {
    const { data: prods } = await supabase
      .from("products")
      .select("id,name,sku,category_id")
      .is("deleted_at", null)
      .order("name");
    const rows: any[][] = [["رقم التصنيف", "رقم التصنيف الفرعي", "رقم الصنف", "اسم الصنف"]];
    for (const p of prods ?? []) {
      const cat = list.find((c) => c.id === p.category_id);
      let parentCode = "", subCode = "";
      if (cat) {
        if (cat.parent_id) {
          const parent = list.find((c) => c.id === cat.parent_id);
          parentCode = String(parent?.sort_order ?? "");
          subCode = String(cat.sort_order ?? "");
        } else {
          parentCode = String(cat.sort_order ?? "");
        }
      }
      rows.push([parentCode, subCode, p.sku ?? "", p.name]);
    }
    await writeSheetFile([{ name: "التصنيفات", aoa: rows }], `categories-${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success("تم التصدير");
  };

  const importExcel = async (file: File) => {
    try {
      const rows: any[] = await readSheetRecords(file);
      let addedCats = 0, addedProds = 0, updated = 0, errors = 0;
      const seenSku = new Set<string>();
      const { data: latest } = await (supabase as any).from("categories").select("*").order("sort_order");
      const cats2: any[] = latest ?? [];
      const findOrCreate = async (code: string, parent_id: string | null, defaultName: string) => {
        const codeNum = Number(code);
        if (!codeNum) return null;
        let found = cats2.find((c) => (c.parent_id ?? null) === parent_id && Number(c.sort_order) === codeNum);
        if (found) return found;
        const { data, error } = await (supabase as any)
          .from("categories")
          .insert({ name: defaultName || `تصنيف ${codeNum}`, parent_id, sort_order: codeNum })
          .select().single();
        if (error) { errors++; return null; }
        cats2.push(data); addedCats++;
        return data;
      };
      for (const r of rows) {
        const pCode = String(r["رقم التصنيف"] ?? "").trim();
        const sCode = String(r["رقم التصنيف الفرعي"] ?? "").trim();
        const sku = String(r["رقم الصنف"] ?? "").trim();
        const name = String(r["اسم الصنف"] ?? "").trim();
        if (!pCode && !sku) continue;
        if (sku && seenSku.has(sku)) { errors++; continue; }
        if (sku) seenSku.add(sku);
        const parentCat = pCode ? await findOrCreate(pCode, null, name || `تصنيف ${pCode}`) : null;
        const subCat = sCode && parentCat ? await findOrCreate(sCode, parentCat.id, name || `فرعي ${sCode}`) : null;
        const finalCatId = subCat?.id ?? parentCat?.id ?? null;
        if (sku && name) {
          const existing = await productsRepo.findBySku(sku);
          if (existing) {
            try { await productsRepo.update(existing.id, { category_id: finalCatId, name }); updated++; }
            catch { errors++; }
          } else {
            try { await productsRepo.create({ sku, name, category_id: finalCatId, is_active: true }); addedProds++; }
            catch { errors++; }
          }
        }
      }
      toast.success(`تصنيفات مضافة: ${addedCats} · منتجات مضافة: ${addedProds} · محدثة: ${updated} · أخطاء: ${errors}`);
      invalidate();
      qc.invalidateQueries({ queryKey: ["products-admin"] });
    } catch (e: any) {
      toast.error(e?.message || "فشل الاستيراد");
    }
  };

  const renderCat = (c: any, depth: number) => {
    const editing = editingId === c.id;
    const isRoot = !c.parent_id;
    const subs = childrenOf(c.id);
    const isExpanded = expanded.has(c.id) || !!search.trim();
    const count = productCount(c);
    return (
      <div key={c.id}>
        <div className="p-3 flex items-center gap-2 border-b" style={{ paddingInlineStart: `${12 + depth * 24}px` }}>
          <button onClick={() => toggleSel(c.id)} className="text-muted-foreground">
            {selected.has(c.id) ? <CheckSquare className="w-4 h-4 text-primary" /> : <Square className="w-4 h-4" />}
          </button>
          {subs.length > 0 ? (
            <button onClick={() => toggleExpand(c.id)} className="w-5 text-xs font-mono">{isExpanded ? "▼" : "◀"}</button>
          ) : (
            <span className="w-5 inline-block" />
          )}
          {editing ? (
            <>
              <input value={editingName} onChange={(e) => setEditingName(e.target.value)} className="flex-1 h-9 rounded border bg-background px-2" />
              <select value={editingParent} onChange={(e) => setEditingParent(e.target.value)} className="h-9 rounded border bg-background px-2 text-sm">
                <option value="">— رئيسي —</option>
                {roots.filter((r) => r.id !== c.id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
              <button onClick={() => saveEdit(c.id)} className="text-xs px-3 h-9 rounded bg-primary text-primary-foreground font-semibold flex items-center gap-1"><Save className="w-3 h-3" /> حفظ</button>
              <button onClick={() => setEditingId(null)} className="text-xs px-3 h-9 rounded border">إلغاء</button>
            </>
          ) : (
            <>
              <label className="w-11 h-11 shrink-0 rounded-lg bg-muted overflow-hidden border cursor-pointer relative group/img" title="رفع صورة غلاف">
                {c.image_url ? (
                  <img src={c.image_url} alt={c.name} loading="lazy" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center"><ImageIcon className="w-4 h-4 text-muted-foreground" /></div>
                )}
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/img:opacity-100 transition flex items-center justify-center">
                  <Upload className="w-4 h-4 text-white" />
                </div>
                <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadCategoryImage(c.id, f); e.currentTarget.value = ""; }} />
              </label>
              <div className="flex-1 min-w-0">
                <div className="font-semibold flex items-center gap-2">
                  {!isRoot && <span className="text-xs text-muted-foreground">└</span>}
                  <span className="truncate">{c.name}</span>
                  <span className="text-xs text-muted-foreground">#{c.sort_order}</span>
                </div>
                <div className="text-xs text-muted-foreground">{count} منتج{subs.length ? ` · ${subs.length} تصنيف فرعي` : ""}</div>
              </div>
              {c.image_url && (
                <button onClick={() => clearCategoryImage(c.id)} className="text-xs px-2 h-9 rounded border text-muted-foreground hover:bg-muted" title="إزالة الصورة"><X className="w-3 h-3" /></button>
              )}
              {isRoot && (
                <button onClick={() => addSubTo(c.id)} className="text-xs px-3 h-9 rounded border hover:bg-muted flex items-center gap-1"><Plus className="w-3 h-3" /> فرعي</button>
              )}
              <button onClick={() => { setEditingId(c.id); setEditingName(c.name); setEditingParent(c.parent_id ?? ""); }} className="text-xs px-3 h-9 rounded border hover:bg-muted flex items-center gap-1"><Pencil className="w-3 h-3" /> تعديل</button>
              <button onClick={() => del(c.id)} className="text-xs px-3 h-9 rounded text-destructive hover:bg-destructive/10"><Trash2 className="w-3 h-3" /></button>
            </>
          )}
        </div>
        {isExpanded && subs.map((s) => renderCat(s, depth + 1))}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        <div className="flex-1 min-w-[240px] flex gap-2">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="اسم التصنيف الجديد" className="flex-1 h-10 rounded-lg border bg-background px-3" />
          <select value={newParentId} onChange={(e) => setNewParentId(e.target.value)} className="h-10 rounded-lg border bg-background px-2 text-sm">
            <option value="">— رئيسي —</option>
            {roots.map((r) => <option key={r.id} value={r.id}>تحت: {r.name}</option>)}
          </select>
          <button onClick={add} className="h-10 px-4 rounded-lg bg-primary text-primary-foreground font-semibold flex items-center gap-1"><Plus className="w-4 h-4" /> إضافة</button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-muted-foreground" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="بحث..." className="flex-1 h-10 rounded-lg border bg-background px-3" />
        </div>
        <button onClick={toggleAll} className="h-10 px-3 rounded-lg border text-sm flex items-center gap-1">
          {selected.size === list.length && list.length ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
          تحديد الكل
        </button>
        {selected.size > 0 && (
          <button onClick={bulkDelete} className="h-10 px-3 rounded-lg bg-destructive text-destructive-foreground text-sm font-semibold flex items-center gap-1"><Trash2 className="w-4 h-4" /> حذف ({selected.size})</button>
        )}
        <button onClick={() => void exportExcel()} className="h-10 px-3 rounded-lg border text-sm flex items-center gap-1"><Download className="w-4 h-4" /> تصدير</button>
        <button onClick={() => fileRef.current?.click()} className="h-10 px-3 rounded-lg border text-sm flex items-center gap-1"><Upload className="w-4 h-4" /> استيراد</button>
        <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importExcel(f); e.target.value = ""; }} />
        <button onClick={() => refetch()} className="h-10 px-3 rounded-lg border text-sm flex items-center gap-1"><RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} /></button>
      </div>
      <div className="text-xs text-muted-foreground p-2 bg-muted/50 rounded-lg">
        نموذج الاستيراد/التصدير: <b>رقم التصنيف</b> — <b>رقم التصنيف الفرعي</b> — <b>رقم الصنف</b> — <b>اسم الصنف</b>. يُستخدم حصريًا في إدارة التصنيفات.
      </div>
      <div className="bg-card border rounded-2xl overflow-hidden">
        {visibleRoots.map((r) => renderCat(r, 0))}
        {!visibleRoots.length && <div className="p-8 text-center text-muted-foreground text-sm">لا توجد تصنيفات</div>}
      </div>
    </div>
  );
}

