import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getDevAiSettings, saveDevAiSettings } from "@/lib/dev-ai.functions";
import { toast } from "sonner";
import { Save, Github, CheckCircle2, AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/admin/dev-ai/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const qc = useQueryClient();
  const getFn = useServerFn(getDevAiSettings);
  const saveFn = useServerFn(saveDevAiSettings);
  const q = useQuery({ queryKey: ["dev-ai-settings"], queryFn: () => getFn() });

  const [owner, setOwner] = useState("");
  const [repo, setRepo] = useState("");
  const [branch, setBranch] = useState("main");
  const [requireApproval, setRequireApproval] = useState(true);
  const [autoTests, setAutoTests] = useState(true);

  useEffect(() => {
    if (q.data?.settings) {
      setOwner(q.data.settings.github_owner ?? "");
      setRepo(q.data.settings.github_repo ?? "");
      setBranch(q.data.settings.github_default_branch ?? "main");
      setRequireApproval(q.data.settings.require_approval ?? true);
      setAutoTests(q.data.settings.auto_run_tests ?? true);
    }
  }, [q.data]);

  const save = useMutation({
    mutationFn: async () => saveFn({ data: {
      github_owner: owner || null,
      github_repo: repo || null,
      github_default_branch: branch || "main",
      require_approval: requireApproval,
      auto_run_tests: autoTests,
    }}),
    onSuccess: () => { toast.success("تم الحفظ"); qc.invalidateQueries({ queryKey: ["dev-ai-settings"] }); },
    onError: (e: any) => toast.error(e?.message ?? "فشل الحفظ"),
  });

  const connected = q.data?.github_connected;

  return (
    <div className="space-y-4 max-w-3xl">
      <div className="rounded-xl border bg-white p-4">
        <h2 className="font-bold mb-3 flex items-center gap-2"><Github className="w-4 h-4" /> ربط GitHub</h2>
        <div className={`text-sm p-3 rounded-lg mb-4 ${connected ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
          {connected ? (
            <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> موصول عبر موصل GitHub الآمن — يمكن إنشاء Pull Requests.</div>
          ) : (
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                لم يتم ربط GitHub بعد. اربط مستودع GitHub الخاص بالمشروع من إعدادات الربط الآمنة لاختيار المستودع.
              </div>
            </div>
          )}
        </div>

        <div className="grid md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold mb-1">GitHub Owner (المستخدم/المنظمة)</label>
            <input value={owner} onChange={(e) => setOwner(e.target.value)} className="w-full border rounded-lg h-10 px-3 text-sm" placeholder="مثال: alameri-org" />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">اسم المستودع</label>
            <input value={repo} onChange={(e) => setRepo(e.target.value)} className="w-full border rounded-lg h-10 px-3 text-sm" placeholder="alameri-store" />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">الفرع الأساسي</label>
            <input value={branch} onChange={(e) => setBranch(e.target.value)} className="w-full border rounded-lg h-10 px-3 text-sm" />
          </div>
        </div>
      </div>

      <div className="rounded-xl border bg-white p-4 space-y-3">
        <h2 className="font-bold">سياسة الأمان</h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={requireApproval} onChange={(e) => setRequireApproval(e.target.checked)} />
          طلب موافقة صريحة قبل إنشاء أي Pull Request
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={autoTests} onChange={(e) => setAutoTests(e.target.checked)} />
          تشغيل الاختبارات تلقائيًا في CI (يتطلب GitHub Actions في المستودع)
        </label>
        <div className="text-xs text-muted-foreground leading-relaxed border-t pt-3">
          <b>ملاحظات:</b>
          <ul className="list-disc ps-5 space-y-1 mt-1">
            <li>لا يتم تنفيذ أي تعديل مباشر على الإنتاج. كل تعديل يمر عبر PR في فرع مستقل.</li>
            <li>الـ PR الأولي يُنشأ كمسودة (Draft) ويحتوي ملفًا وصفيًا للتعديل — راجعه واحوّله إلى تعديل فعلي قبل الدمج.</li>
            <li>سجل كامل لكل قرار متاح في تبويب «سجل التدقيق» ويمكن التراجع لأي إصدار عبر Git.</li>
          </ul>
        </div>
      </div>

      <button onClick={() => save.mutate()} disabled={save.isPending} className="bg-primary text-primary-foreground rounded-lg h-11 px-6 font-bold flex items-center gap-2 disabled:opacity-50">
        <Save className="w-4 h-4" /> حفظ الإعدادات
      </button>
    </div>
  );
}
