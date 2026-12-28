/**
 * مكونات عرض اللوحة التنفيذية (بطاقات المؤشرات وجداول الأصناف).
 * فُصلت عن الصفحة في المرحلة السادسة (بند 6) دون تغيير في العرض.
 */
import { Package } from "lucide-react";
import { nfInt, nfNum, VEL_LABEL, VEL_COLOR, type Item } from "./analysis";

export function Kpi({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: string }) {
  const tones: Record<string, string> = {
    indigo: "bg-indigo-50 text-indigo-700 border-indigo-200",
    emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
    rose: "bg-rose-50 text-rose-700 border-rose-200",
    amber: "bg-amber-50 text-amber-700 border-amber-200",
    orange: "bg-orange-50 text-orange-700 border-orange-200",
    violet: "bg-violet-50 text-violet-700 border-violet-200",
    cyan: "bg-cyan-50 text-cyan-700 border-cyan-200",
    teal: "bg-teal-50 text-teal-700 border-teal-200",
  };
  return (
    <div className={`border rounded-xl p-3 ${tones[tone]}`}>
      <div className="flex items-center gap-1.5 text-[11px] font-semibold opacity-80">
        <span className="w-3.5 h-3.5">{icon}</span>{label}
      </div>
      <div className="text-xl font-extrabold mt-1">{value}</div>
    </div>
  );
}

export function ItemTable({ title, icon, items, kind }: { title: string; icon: React.ReactNode; items: Item[]; kind: "critical" | "overstock" | "dead" }) {
  return (
    <section className="bg-card border rounded-2xl p-4">
      <h3 className="font-bold mb-2 flex items-center gap-2 text-sm">{icon} {title} <span className="text-xs text-muted-foreground">({items.length})</span></h3>
      <div className="overflow-x-auto text-xs max-h-80 overflow-y-auto">
        <table className="w-full text-right">
          <thead className="bg-muted/50 sticky top-0"><tr>
            <th className="p-1.5">الصنف</th><th className="p-1.5">مخزن</th><th className="p-1.5">الرصيد</th>
            {kind !== "dead" && <th className="p-1.5">التغطية</th>}
            {kind === "dead" && <th className="p-1.5">قيمة</th>}
          </tr></thead>
          <tbody>
            {items.slice(0, 40).map((i) => (
              <tr key={i.sku} className="border-t">
                <td className="p-1.5 truncate max-w-[140px]" title={i.name}>{i.name}</td>
                <td className="p-1.5">{i.topWarehouse}</td>
                <td className="p-1.5">{nfInt.format(i.stock)}</td>
                {kind !== "dead" && <td className="p-1.5 font-bold">{i.daysCover !== null ? `${Math.round(i.daysCover)} يوم` : "—"}</td>}
                {kind === "dead" && <td className="p-1.5 font-bold">{nfInt.format(i.stockValue)}</td>}
              </tr>
            ))}
            {!items.length && <tr><td colSpan={4} className="p-4 text-center text-muted-foreground">لا نتائج.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

