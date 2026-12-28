/**
 * لوحة التعديل السريع — تحرير المخزون والسعر الأساسي مباشرة من الصفحة الرئيسية.
 * تعتمد Quick Data Grid وتمر عبر طبقة الوصول للبيانات فقط، مع تسجيل تدقيق كامل
 * وحماية العمليات الحسّاسة أثناء انقطاع الاتصال.
 */
import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Zap } from "lucide-react";
import { QuickDataGrid, type GridColumn } from "./QuickDataGrid";
import { productsRepo, pricesRepo } from "@/lib/data/catalog.repo";
import { supabase } from "@/integrations/supabase/client";
import { guardSensitive } from "@/lib/offline/guards";
import { logAudit } from "@/lib/audit";
import { usePermissions } from "@/hooks/use-permissions";

/** الفئة المرجعية للسعر الأساسي. */
const BASE_TIER = "wholesale_wholesale";

interface Row {
  id: string;
  name: string;
  sku: string | null;
  stock: number;
  base: number;
}

export function QuickEditPanel() {
  const qc = useQueryClient();
  const { can } = usePermissions();
  const canStock = can("stock.edit");
  const canPrice = can("pricing.apply");

  const { data: rows = [] } = useQuery({
    queryKey: ["quick-edit-rows"],
    queryFn: async (): Promise<Row[]> => {
      const products = await productsRepo.list({ activeOnly: true, select: "id,name,sku,stock" });
      const { data: prices } = await supabase
        .from("product_prices")
        .select("product_id,price,tier")
        .eq("tier", BASE_TIER);
      const map = new Map((prices ?? []).map((p: any) => [p.product_id, Number(p.price) || 0]));
      return products.map((p: any) => ({
        id: p.id,
        name: p.name,
        sku: p.sku ?? null,
        stock: Number(p.stock) || 0,
        base: map.get(p.id) ?? 0,
      }));
    },
  });

  const columns = useMemo<GridColumn<Row>[]>(() => [
    { key: "name", label: "الصنف", value: (r) => (r.sku ? `${r.name} — ${r.sku}` : r.name) },
    { key: "stock", label: "المخزون", value: (r) => r.stock, editable: canStock, width: "24%", align: "center" },
    { key: "base", label: "السعر الأساسي", value: (r) => r.base, editable: canPrice, width: "28%", align: "center" },

  ], [canStock, canPrice]);


  const onSave = async (changes: Record<string, Record<string, number>>) => {
    const ids = Object.keys(changes);
    if (!ids.length) return;
    const priceRows: Array<{ product_id: string; tier: string; price: number }> = [];
    let stockUpdates = 0;

    const hasPrice = ids.some((id) => changes[id].base !== undefined);
    if (hasPrice && !guardSensitive("pricing.apply")) return;

    try {
      for (const id of ids) {
        const c = changes[id];
        if (c.stock !== undefined) {
          await productsRepo.update(id, { stock: Math.max(0, Math.round(c.stock)) });
          stockUpdates++;
        }
        if (c.base !== undefined) priceRows.push({ product_id: id, tier: BASE_TIER, price: c.base });
      }
      if (priceRows.length) await pricesRepo.upsert(priceRows);

      await logAudit("quick_edit.apply", "products", undefined, {
        stock_updates: stockUpdates,
        price_updates: priceRows.length,
      }).catch(() => undefined);

      toast.success(`تم الحفظ — ${stockUpdates} مخزون · ${priceRows.length} سعر`);
      qc.invalidateQueries({ queryKey: ["quick-edit-rows"] });
      qc.invalidateQueries({ queryKey: ["admin-stats"] });
      qc.invalidateQueries({ queryKey: ["admin-exec-ops"] });
    } catch (e) {
      toast.error((e as Error).message || "تعذّر الحفظ");
    }
  };

  if (!canStock && !canPrice) return null;

  return (
    <section className="space-y-2">
      <h2 className="font-bold flex items-center gap-2 text-sm">
        <Zap className="w-4 h-4 text-gold" /> المخزون والسعر الأساسي
      </h2>

      <QuickDataGrid
        rows={rows}
        columns={columns}
        rowId={(r) => r.id}
        searchText={(r) => `${r.name} ${r.sku ?? ""}`}
        onSave={onSave}
        emptyLabel="لا توجد أصناف فعّالة"
      />
    </section>
  );
}
