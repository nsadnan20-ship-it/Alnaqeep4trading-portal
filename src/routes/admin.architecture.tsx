import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { buildSystemReport, renderMarkdown, renderTree } from "@/lib/registry";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Download, FileJson, FileText, Network } from "lucide-react";

export const Route = createFileRoute("/admin/architecture")({
  head: () => ({ meta: [{ title: "معمارية النظام | بوابة العامري" }] }),
  component: ArchitecturePage,
});

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

function ArchitecturePage() {
  const report = useMemo(() => buildSystemReport(), []);
  const [tab, setTab] = useState<"tree" | "md">("tree");
  const md = useMemo(() => renderMarkdown(report), [report]);
  const tree = useMemo(() => renderTree(report), [report]);

  return (
    <div className="space-y-4" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2"><Network className="w-5 h-5" /> معمارية النظام</h2>
          <p className="text-sm text-muted-foreground">توثيق مُولَّد تلقائيًا من سجل الوحدات والصفحات والصلاحيات داخل الكود.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => download(`system-architecture-${stamp()}.md`, md, "text/markdown;charset=utf-8")}>
            <Download className="w-4 h-4 ml-1" /> Markdown
          </Button>
          <Button variant="outline" size="sm" onClick={() => download(`system-architecture-${stamp()}.json`, JSON.stringify(report, null, 2), "application/json")}>
            <FileJson className="w-4 h-4 ml-1" /> JSON
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="الوحدات" value={report.modules.length} />
        <Stat label="الصفحات" value={report.modules.reduce((s, m) => s + m.pages.length, 0)} />
        <Stat label="الصلاحيات" value={report.permissions.length} />
        <Stat label="الأدوار" value={report.roles.length} />
      </div>

      <div className="flex gap-2">
        <Button size="sm" variant={tab === "tree" ? "default" : "outline"} onClick={() => setTab("tree")}>
          <Network className="w-4 h-4 ml-1" /> الشجرة
        </Button>
        <Button size="sm" variant={tab === "md" ? "default" : "outline"} onClick={() => setTab("md")}>
          <FileText className="w-4 h-4 ml-1" /> التوثيق الكامل
        </Button>
      </div>

      <Card className="p-4 overflow-auto max-h-[70vh]">
        <pre className="text-xs leading-6 whitespace-pre-wrap font-mono" dir="ltr">{tab === "tree" ? tree : md}</pre>
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card className="p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-extrabold">{value}</div>
    </Card>
  );
}
