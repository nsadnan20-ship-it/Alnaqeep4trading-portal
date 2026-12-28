/**
 * محرك الاستيراد الموحّد — نقطة دخول واحدة.
 * لم يعد هناك مسار استيراد خاص بالأصناف: كل الملفات (أصناف، أسعار، مخزون،
 * عملاء، ذمم، حركات) تمر من «مركز البيانات الموحّد» بنفس المنطق:
 * قراءة أي ملف → مطابقة ذكية للأعمدة → مراجعة الربط → منطقة مؤقتة → اعتماد.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { FileSpreadsheet, ArrowLeft, Wand2, ShieldCheck, Brain } from "lucide-react";

export const Route = createFileRoute("/admin/import")({
  component: AdminImport,
  head: () => ({
    meta: [
      { title: "محرك الاستيراد الموحّد | بوابة العامري الذكية" },
      {
        name: "description",
        content: "استيراد أي ملف من أي مصدر عبر مطابقة ذكية للأعمدة ومراجعة ربط قبل الاعتماد.",
      },
    ],
  }),
});

const FEATURES = [
  { icon: Wand2, title: "مطابقة ذكية للأعمدة", body: "يتعرّف النظام على مسميات الأعمدة المختلفة (عربي/إنجليزي) ويحوّلها إلى الحقول الرسمية تلقائيًا." },
  { icon: Brain, title: "ربط متعلِّم", body: "أي تصحيح يدوي للربط يُحفظ ويُطبَّق تلقائيًا في كل الاستيرادات القادمة." },
  { icon: ShieldCheck, title: "منطقة مؤقتة آمنة", body: "لا تُكتب أي بيانات قبل التحقق الكامل وتقرير الجودة وإمكانية التراجع." },
];

function AdminImport() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold flex items-center gap-2">
        <FileSpreadsheet className="w-5 h-5 text-primary" /> محرك الاستيراد الموحّد
      </h1>

      <div className="bg-card border rounded-2xl p-5 space-y-4">
        <p className="text-sm text-muted-foreground leading-relaxed">
          تم توحيد جميع شاشات الاستيراد في مسار واحد داخل <strong>مركز البيانات الموحّد</strong>.
          يدعم المحرك ملفات Excel و CSV و JSON و PDF والصور (تعرّف ضوئي) من أي نظام مصدر،
          ويعتمد أسماء الحقول الرسمية في النظام بغض النظر عن مسميات الأعمدة في الملف.
        </p>

        <div className="grid sm:grid-cols-3 gap-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-xl border p-3 bg-muted/30">
              <f.icon className="w-4 h-4 text-primary" />
              <div className="font-bold text-sm mt-2">{f.title}</div>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{f.body}</p>
            </div>
          ))}
        </div>

        <Link
          to="/admin/data-center"
          className="inline-flex h-10 px-4 items-center gap-2 rounded-lg bg-primary text-primary-foreground font-bold text-sm"
        >
          فتح مركز البيانات الموحّد <ArrowLeft className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
