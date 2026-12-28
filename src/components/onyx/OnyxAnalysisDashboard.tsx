/**
 * لوحة تحليل أونكس — صفحة واحدة رأسية ممتدة.
 * كل الأرقام مصدرها الملف المستورد فقط (Dataset معزول) ولا تُقرأ أي بيانات حية.
 */
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { OnyxAnalysis } from "@/lib/onyx/sandbox-analysis";
import { AlertTriangle, Boxes, LineChart as LineIcon, Lightbulb, ListChecks, Users } from "lucide-react";

const COLORS = ["#0d9488", "#f59e0b", "#0ea5e9", "#a855f7", "#ef4444"];
const fmt = (v: number) => new Intl.NumberFormat("ar-YE", { maximumFractionDigits: 0 }).format(v);

function Section({ title, icon, children }: { title: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card p-4 space-y-3">
      <h3 className="font-bold flex items-center gap-2 text-primary">{icon}{title}</h3>
      {children}
    </section>
  );
}

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  if (!rows.length) return <div className="text-sm text-muted-foreground">لا توجد بيانات في الملف لهذا القسم</div>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-muted-foreground border-b">
            {head.map((h) => <th key={h} className="text-right py-2 px-2 font-medium whitespace-nowrap">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b last:border-0">
              {r.map((c, j) => <td key={j} className="py-1.5 px-2 whitespace-nowrap">{typeof c === "number" ? fmt(c) : c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function OnyxAnalysisDashboard({ a, datasetName }: { a: OnyxAnalysis; datasetName: string }) {
  return (
    <div className="space-y-4" dir="rtl">
      <div className="rounded-2xl border bg-primary/5 p-4">
        <div className="font-bold">تحليل ملف أونكس: {datasetName}</div>
        <p className="text-sm text-muted-foreground mt-1">
          بيئة تحليلية معزولة 100% — كل النتائج أدناه محسوبة من الملف المستورد فقط، ولا تُقرأ ولا تُعدّل أي بيانات تشغيلية حية.
        </p>
        <div className="text-xs text-muted-foreground mt-2">
          صفوف: أصناف {a.rowsByKind.products} · مخزون {a.rowsByKind.stock} · مبيعات {a.rowsByKind.sales} ·
          مشتريات {a.rowsByKind.purchases} · عملاء {a.rowsByKind.customers}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {a.kpis.map((k) => (
          <div key={k.label} className="rounded-2xl border bg-card p-3">
            <div className="text-xs text-muted-foreground">{k.label}</div>
            <div className="text-xl font-extrabold">{fmt(k.value)}{k.unit === "percent" ? "%" : ""}</div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <Section title="التحليل التنفيذي — اتجاه المبيعات" icon={<LineIcon className="w-4 h-4" />}>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={a.salesByMonth}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Line type="monotone" dataKey="amount" stroke="#0d9488" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={a.topItems.slice(0, 8)}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="sku" fontSize={10} />
                <YAxis fontSize={10} />
                <Tooltip />
                <Bar dataKey="amount" fill="#f59e0b" radius={4} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip />
                <Pie data={a.abc} dataKey="amount" nameKey="grade" outerRadius={80} label>
                  {a.abc.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </Section>

      <Section title="تحليل المخزون" icon={<Boxes className="w-4 h-4" />}>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
          <div className="rounded-xl border p-2"><div className="text-xs text-muted-foreground">الأصناف</div><b>{fmt(a.inventory.skus)}</b></div>
          <div className="rounded-xl border p-2"><div className="text-xs text-muted-foreground">إجمالي الكميات</div><b>{fmt(a.inventory.totalQty)}</b></div>
          <div className="rounded-xl border p-2"><div className="text-xs text-muted-foreground">قيمة المخزون</div><b>{fmt(a.inventory.inventoryValue)}</b></div>
          <div className="rounded-xl border p-2"><div className="text-xs text-muted-foreground">رصيد صفري</div><b>{fmt(a.inventory.zeroStock)}</b></div>
          <div className="rounded-xl border p-2"><div className="text-xs text-muted-foreground">رصيد سالب</div><b>{fmt(a.inventory.negativeStock)}</b></div>
        </div>
        <Table
          head={["رقم الصنف", "الاسم", "الكمية", "القيمة"]}
          rows={a.inventory.topValue.map((r) => [r.sku, r.name, r.qty, r.value])}
        />
      </Section>

      <Section title="تحليل المبيعات — أعلى الأصناف" icon={<LineIcon className="w-4 h-4" />}>
        <Table head={["رقم الصنف", "الاسم", "الكمية", "القيمة"]} rows={a.topItems.map((r) => [r.sku, r.name, r.qty, r.amount])} />
      </Section>

      <Section title="تحليل المشتريات والموردين" icon={<ListChecks className="w-4 h-4" />}>
        <Table head={["المورد", "القيمة", "الكمية"]} rows={a.purchasing.map((r) => [r.supplier, r.amount, r.qty])} />
      </Section>

      <Section title="تحليل العملاء" icon={<Users className="w-4 h-4" />}>
        <Table head={["العميل", "القيمة", "عدد الحركات"]} rows={a.customers.map((r) => [r.customer, r.amount, r.orders])} />
      </Section>

      <Section title="التوصيات" icon={<Lightbulb className="w-4 h-4" />}>
        <ul className="space-y-2">
          {a.recommendations.map((r, i) => (
            <li key={i} className="rounded-xl border p-3">
              <div className="font-bold text-sm">{r.title}</div>
              <div className="text-sm text-muted-foreground">{r.detail}</div>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="التنبؤات — تغطية المخزون بالأيام" icon={<LineIcon className="w-4 h-4" />}>
        <Table
          head={["رقم الصنف", "الاسم", "متوسط شهري", "الرصيد", "أيام التغطية"]}
          rows={a.forecasts.map((f) => [f.sku, f.name, f.monthlyAvg, f.stock, f.daysCover >= 9999 ? "—" : f.daysCover])}
        />
      </Section>

      <Section title="التنبيهات" icon={<AlertTriangle className="w-4 h-4" />}>
        <ul className="space-y-2 text-sm">
          {a.alerts.map((al, i) => (
            <li key={i} className={`rounded-xl border p-2 ${al.level === "critical" ? "border-destructive/50 bg-destructive/5" : al.level === "warning" ? "border-amber-400/60 bg-amber-50" : ""}`}>
              {al.message}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="التقارير الذكية" icon={<ListChecks className="w-4 h-4" />}>
        <div className="grid md:grid-cols-2 gap-3">
          {a.reports.map((rep) => (
            <div key={rep.title} className="rounded-xl border p-3">
              <div className="font-bold text-sm mb-2">{rep.title}</div>
              {rep.rows.map((r) => (
                <div key={r.label} className="flex justify-between text-sm border-b last:border-0 py-1">
                  <span className="text-muted-foreground">{r.label}</span><b>{r.value}</b>
                </div>
              ))}
            </div>
          ))}
        </div>
      </Section>

      <Section title="الأصناف الراكدة (تفصيلي)" icon={<Boxes className="w-4 h-4" />}>
        <Table head={["رقم الصنف", "الاسم", "الرصيد"]} rows={a.slowItems.map((r) => [r.sku, r.name, r.stock])} />
      </Section>
    </div>
  );
}
